import { beforeEach, describe, expect, it, vi } from "vitest";
import { markNotificationsRead, notificationsQuery } from "@/lib/notifications";

const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));

describe("private notification reads", () => {
  beforeEach(() => vi.clearAllMocks());

  it("scopes the list and exact unread count to the recipient", async () => {
    const filters: Array<[string, string]> = [];
    const selects: unknown[][] = [];
    mocks.from.mockImplementation(() => ({
      select: (...args: unknown[]) => {
        selects.push(args);
        const result = { data: [], count: 73, error: null };
        const chain = {
          eq: (column: string, value: string) => { filters.push([column, value]); return chain; },
          order: () => chain,
          limit: () => Promise.resolve(result),
          is: () => Promise.resolve(result),
        };
        return chain;
      },
    }));
    const options = notificationsQuery("merchant-a");
    const fn = options.queryFn;
    if (typeof fn !== "function") throw new Error("Missing notification reader");
    const result = await fn({} as Parameters<typeof fn>[0]);
    expect(filters).toEqual([["recipient_id", "merchant-a"], ["recipient_id", "merchant-a"]]);
    expect(selects[1]).toEqual(["id", { count: "exact", head: true }]);
    expect(result.unread).toBe(73);
  });

  it("only changes read state for the recipient's unread notification", async () => {
    const update = vi.fn();
    const filters: Array<[string, string]> = [];
    const is = vi.fn();
    const chain = {
      eq: (column: string, value: string) => { filters.push([column, value]); return chain; },
      is: (...args: unknown[]) => { is(...args); return chain; },
      then: (resolve: (value: { error: null }) => void) => resolve({ error: null }),
    };
    mocks.from.mockReturnValue({ update: (value: unknown) => { update(value); return chain; } });
    await markNotificationsRead("merchant-a", "notification-1");
    expect(filters).toEqual([["recipient_id", "merchant-a"], ["id", "notification-1"]]);
    expect(is).toHaveBeenCalledWith("read_at", null);
    expect(update).toHaveBeenCalledWith({ read_at: expect.any(String) });
  });

  it("surfaces a rejected read-state update instead of reporting success", async () => {
    mocks.from.mockReturnValue({ update: () => ({ eq: () => ({ is: () => Promise.resolve({ error: { message: "denied" } }) }) }) });
    await expect(markNotificationsRead("merchant-a")).rejects.toThrow("Impossible de marquer");
  });
});