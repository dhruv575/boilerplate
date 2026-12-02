/** Rule map of the Stxcks oxlint plugin (implementation in index.js). */
export declare const rules: Record<string, { meta: { type: string; docs: { description: string } }; create: (context: unknown) => object }>;
declare const plugin: { meta: { name: string }; rules: typeof rules };
export default plugin;
