import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "./helpers/sheets-fixture";

process.env.TZ = "Asia/Jakarta";

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" });
});

afterEach(() => {
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});
