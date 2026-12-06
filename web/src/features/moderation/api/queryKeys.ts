// React Query keys of the admin area (see groups/api/queryKeys.ts for the idea).
// Removed on sign-out with the rest of the user's data (switchUser / useSignOut).
export const adminKeys = {
  all: ["admin"] as const,
  queue: () => [...adminKeys.all, "reports"] as const,
};
