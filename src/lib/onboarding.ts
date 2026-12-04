import { z } from "zod";

export const shopSetupSchema = z.object({
  shop_name: z.string().trim().min(2).max(100),
  full_name: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(30),
}).strict();

export function merchantDestination(account: { roles: string[]; shop: unknown } | null): "/auth" | "/acces-refuse" | "/configuration" | "/app" {
  if (!account) return "/auth";
  if (!account.roles.includes("merchant")) return "/acces-refuse";
  return account.shop ? "/app" : "/configuration";
}

export function recoveryAllowed(userId: string | null, recoveryUserId: string | null, recoveryHash: boolean): boolean {
  return userId !== null && (recoveryHash || userId === recoveryUserId);
}