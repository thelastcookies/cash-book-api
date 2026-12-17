import logger from '../utils/log.ts';
import { prisma } from '../prisma.ts';

/** AI 服务配置：OpenAI 兼容协议，默认指向 DeepSeek */
const AI_BASE_URL = process.env.AI_BASE_URL ?? 'https://api.deepseek.com';
const AI_API_KEY = process.env.AI_API_KEY ?? '';
const AI_MODEL = process.env.AI_MODEL ?? 'deepseek-chat';
/** 单次请求超时时间（毫秒） */
const AI_TIMEOUT_MS = 10000;
/** 失败重试次数（额外重试 1 次，共最多 2 次请求） */
const AI_MAX_RETRY = 2;

/** 分类任务的 system prompt：要求只输出 JSON，无匹配类别时 categoryId 为 null */
const CLASSIFY_SYSTEM_PROMPT = '你是记账消费分类助手。根据给定的消费记录描述，从「可选类别」中挑选最匹配的一个类别 id。只输出 JSON，格式为 {"categoryId": <类别 id 或 null>}；没有合适的类别时 categoryId 为 null。不要输出任何其他内容。';

/** 类别选项（用于注入 prompt 与结果校验），remark 为人工维护的分类参考说明 */
interface CategoryOption {
  id: number;
  name: string;
  remark: string | null;
}

/** 从 OpenAI 兼容的 chat completion 响应中提取首个 choice 的 message.content */
const extractContent = (payload: unknown): string | undefined => {
  if (typeof payload !== 'object' || payload === null || !('choices' in payload)) return undefined;
  const choices = payload.choices;
  if (!Array.isArray(choices) || choices.length === 0) return undefined;
  const first = choices[0];
  if (typeof first !== 'object' || first === null || !('message' in first)) return undefined;
  const message = first.message;
  if (typeof message !== 'object' || message === null || !('content' in message)) return undefined;
  const content = message.content;
  return typeof content === 'string' ? content : undefined;
};

/** 调用一次分类接口并解析结果：返回合法类别 id；AI 判定无匹配或返回无效 id 时返回 null */
const requestClassification = async (recordText: string, categories: CategoryOption[]): Promise<number | null> => {
  const categoryListText = categories
  .map((category) => (category.remark
    ? `${category.id}: ${category.name}（${category.remark}）`
    : `${category.id}: ${category.name}`))
  .join('\n');

  const response = await fetch(`${AI_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_API_KEY}`,
    },
    body: JSON.stringify({
      model: AI_MODEL,
      messages: [
        { role: 'system', content: CLASSIFY_SYSTEM_PROMPT },
        {
          role: 'user',
          content: `可选类别（括号内为类别备注，可作为分类参考）：\n${categoryListText}\n\n消费记录：${recordText}`,
        },
      ],
      // 强制 JSON 输出，降低解析失败概率
      response_format: { type: 'json_object' },
      temperature: 0.1,
    }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`AI 接口响应异常：HTTP ${response.status}`);
  }

  const content = extractContent(await response.json());
  if (content === undefined) {
    throw new Error('AI 响应格式异常：未找到 message.content');
  }

  const parsed: unknown = JSON.parse(content);
  if (typeof parsed !== 'object' || parsed === null || !('categoryId' in parsed)) return null;
  const categoryId = parsed.categoryId;
  // 返回的 id 必须在类别列表内（防幻觉），否则视为无匹配
  if (typeof categoryId !== 'number' || !categories.some((category) => category.id === categoryId)) return null;
  return categoryId;
};

/**
 * 对消费记录进行 AI 分类，返回匹配的类别 id。
 * 网络或解析类失败会重试 1 次，最终仍失败时抛出错误；无匹配类别时返回 null
 */
export const classifyRecord = async (recordText: string): Promise<number | null> => {
  if (!AI_API_KEY) {
    throw new Error('AI_API_KEY 未配置');
  }

  const categories = await prisma.category.findMany({
    orderBy: { id: 'asc' },
    select: { id: true, name: true, remark: true },
  });
  // 尚无类别时无需调用 AI，直接视为未分类
  if (categories.length === 0) return null;

  let lastError: unknown;
  for (let attempt = 1; attempt <= AI_MAX_RETRY; attempt++) {
    try {
      return await requestClassification(recordText, categories);
    } catch (err) {
      lastError = err;
      logger.error(`AI 分类失败（第 ${attempt} 次请求）`, err);
    }
  }
  throw lastError;
};
