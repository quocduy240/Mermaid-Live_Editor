// Test stub for Cloudflare's built-in `cloudflare:workers` module in Node/Jest.
export abstract class WorkerEntrypoint<Env = unknown, _Props = unknown> {
  protected ctx: unknown;
  protected env: Env;

  constructor(ctx: unknown, env: Env) {
    this.ctx = ctx;
    this.env = env;
  }
}
