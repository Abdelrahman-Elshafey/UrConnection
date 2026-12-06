import { reviewQueueSchema, type ReportGroupInput, type ReviewQueue } from "@urconnections/shared";
import { apiGet, apiSendNoContent } from "../../../lib/apiClient";

const groupPath = (id: string) => encodeURIComponent(id);

/** Report a group (signed in, verified email). Reporting it twice is harmless. */
export const reportGroup = ({ id, ...input }: ReportGroupInput & { id: string }): Promise<void> =>
  apiSendNoContent("POST", `/api/groups/${groupPath(id)}/reports`, input);

// Admin only. The API answers 404 to everyone else, so these never work without the role:
// hiding the admin page in the browser is convenience, the API is the lock.

/** Groups with open reports or hidden, most reported first. */
export const getReviewQueue = (): Promise<ReviewQueue> => apiGet("/api/admin/reports", reviewQueueSchema);

export const hideGroup = (id: string): Promise<void> => apiSendNoContent("POST", `/api/admin/groups/${groupPath(id)}/hide`);

export const restoreGroup = (id: string): Promise<void> => apiSendNoContent("POST", `/api/admin/groups/${groupPath(id)}/restore`);

export const adminDeleteGroup = (id: string): Promise<void> => apiSendNoContent("DELETE", `/api/admin/groups/${groupPath(id)}`);
