import ihttps from '@/lib/api/ihttp';

export interface CreateAnnouncementBody {
  title: string;
  content: string;
  attachments?: string[];
  attachmentsFileUrl?: string[];
  attachmentsImageUrl?: string[];
  isActive?: boolean;
  isPinned?: boolean;
  /** board category: GENERAL, NEWS, POLICY, EVENT, HOLIDAY */
  category?: string;
  createdBy?: string;
  createdByLoginId?: string;
  createdAt?: string;
  updatedAt?: string;
}

//Ge all announcements for normal user
export const getAllAnnouncementsForUser = async () => {
  const tid = localStorage.getItem('tid');
  return ihttps.get('summary/announcements/all', {
    headers: {
      Authorization: `Bearer ${tid}`
    }
  });
};

// Get all annountments for admin
export const getAllAnnouncements = async () => {
  const tid = localStorage.getItem('tid');
  return ihttps.get('admin/announcements/all', {
    headers: {
      Authorization: `Bearer ${tid}`
    }
  });
};

/** Get announcement by ID. */
export const getAnnouncementById = async (id: number | string) => {
  return ihttps.get(`admin/announcements/${id}`);
};

/** Create a new announcement*/
export const createAnnouncement = async (
  body: CreateAnnouncementBody | FormData
) => {
  return ihttps.post('admin/announcements', body);
};

/** Update an announcement.*/
export const updateAnnouncement = async (
  id: number | string,
  body: Partial<CreateAnnouncementBody> | FormData
) => {
  return ihttps.put(`admin/announcements/${id}`, body);
};

/** Delete an announcement. */
export const deleteAnnouncement = async (id: number | string) => {
  return ihttps.delete(`admin/announcements/${id}`);
};
