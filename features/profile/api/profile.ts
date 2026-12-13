/** Self-service profile, HR review of profile changes, and company admins. */
import ihttps from '@/lib/api/ihttp';

export type ProfileChange = {
  id: number;
  field: string;
  oldValue?: string | null;
  newValue?: string | null;
  note?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
  createdAt: string;
  decidedAt?: string | null;
  decisionNote?: string | null;
  decidedBy?: string | null;
  employee?: {
    id: number;
    loginId: string;
    name: string;
    internalId: string;
    department: string;
    position: string;
  };
};

export type MyProfile = {
  profile: Record<string, any>;
  freeFields: string[];
  checkedFields: string[];
  changes: ProfileChange[];
};

export const getMyProfile = () => ihttps.get('v1/me/profile');

/** contact details: saved straight away */
export const saveMyContact = (body: Record<string, string>) =>
  ihttps.patch('v1/me/profile/contact', body);

/** personal details: sent to HR */
export const requestProfileChange = (
  fields: Record<string, string>,
  note: string
) => ihttps.post('v1/me/profile/changes', { fields, note });

export const withdrawProfileChange = (id: number) =>
  ihttps.post(`v1/me/profile/changes/${id}/withdraw`);

export const listProfileChanges = (status = 'PENDING') =>
  ihttps.get('admin/profile-changes', { params: { status } });

export const profileChangesPending = () =>
  ihttps.get('admin/profile-changes/pending-count');

export const approveProfileChange = (id: number, note?: string) =>
  ihttps.post(`admin/profile-changes/${id}/approve`, { note });

export const rejectProfileChange = (id: number, note: string) =>
  ihttps.post(`admin/profile-changes/${id}/reject`, { note });

export type CompanyAdmin = {
  loginId: string;
  name: string;
  email?: string;
  position?: string;
  department?: string;
  profilePhoto?: string;
  you: boolean;
};

export const listAdmins = () => ihttps.get('admin/roles/admins');
export const addAdmin = (loginId: string) =>
  ihttps.post(`admin/roles/admins/${encodeURIComponent(loginId)}`);
export const removeAdmin = (loginId: string) =>
  ihttps.delete(`admin/roles/admins/${encodeURIComponent(loginId)}`);
