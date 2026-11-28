export declare const DEMO_PASSWORD_HASH: string;
export declare function buildDemo(now?: number): Record<string, unknown[]>;
export declare function demoSql(now?: number): string;
export declare const REAL_FOLLOWS: string[];
export declare const REAL_POPULAR: string[];
export declare function realDemoSql(recent: { id: number; slug: string }[], now?: number): string;
