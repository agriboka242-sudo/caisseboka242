import { beforeEach, describe, expect, it, vi } from "vitest";
import { accountQueryOptions } from "@/lib/account";

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser: mocks.getUser }, from: mocks.from } }));

describe("account reads are scoped to the validated identity", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(["merchant-a", "merchant-b"])("uses %s for every owner filter", async (userId) => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: userId, email: null } }, error: null });
    const filters: Array<[string, string, string]> = [];
    mocks.from.mockImplementation((table: string) => ({
      select: () => ({
        eq: (column: string, id: string) => {
          filters.push([table, column, id]);
          const result = { data: table === "user_roles" ? [{ role: "merchant" }] : { id: table === "shops" ? `shop-${id}` : id }, error: null };
          return table === "user_roles" ? Promise.resolve(result) : { maybeSingle: () => Promise.resolve(result) };
        },
      }),
    }));
    const queryFn = accountQueryOptions().queryFn;
    if (typeof queryFn !== "function") throw new Error("Missing account reader");
    const result = await queryFn({} as Parameters<typeof queryFn>[0]);
    expect(filters).toEqual([["user_roles", "user_id", userId], ["profiles", "id", userId], ["shops", "owner_id", userId]]);
    expect(result?.shop?.id).toBe(`shop-${userId}`);
  });

  it("does not read private tables when authentication fails", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: new Error("invalid token") });
    const queryFn = accountQueryOptions().queryFn;
    if (typeof queryFn !== "function") throw new Error("Missing account reader");
    expect(await queryFn({} as Parameters<typeof queryFn>[0])).toBeNull();
    expect(mocks.from).not.toHaveBeenCalled();
  });
});