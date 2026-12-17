interface ImportMetaEnv {
    readonly NODE_ENV: string;
    readonly PORT: string;
    /** 调试日志过滤，如 "prisma:" */
    readonly DEBUG: string;
    readonly DATABASE_URL: string;
    readonly DATABASE_USER: string;
    readonly DATABASE_PASSWORD: string;
    readonly DATABASE_HOST: string;
    readonly DATABASE_NAME: string;
    readonly DATABASE_PORT: string;
    /** AI 分类配置（OpenAI 兼容协议） */
    readonly AI_BASE_URL: string;
    readonly AI_API_KEY: string;
    readonly AI_MODEL: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}

/** 与 Node 的全局 ProcessEnv 合并，使 process.env 读取环境变量时同样获得类型提示 */
interface ProcessEnv extends ImportMetaEnv {}
