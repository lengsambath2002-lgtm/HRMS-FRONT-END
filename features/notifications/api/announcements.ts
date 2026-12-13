import ihttps from '@/lib/api/ihttp';

export interface CreateAnnouncementBody {
  title: string;
  content: string;
  attachments?: string[];
  attachmentsFileUrl?: string[];
  attachmentsImageUrl?: string[];
  isActive?: boolean;
  isPinned?: boolean;
  createdBy?: string;
  createdByLoginId?: string;
  createdAt?: string;
  updatedAt?: string;
}

// Get announcements for user
export const getAnnouncementsForUser = async (
  page: number,
  size: number,
  sortDirection: string
) => {
  return ihttps.get(
    `summary/announcements?page=${page}&size=${size}&sort=${sortDirection}`
  );
};
//Ge all announcements for normal user
export const getAllAnnouncementsForUser = async () => {
  const tid = localStorage.getItem('tid');
  return ihttps.get('summary/announcements/all', {
    headers: {
      Authorization: `Bearer ${tid}`
    }
  });
};

// Get annountments for admin
export const getAnnouncements = async (
  page: number,
  size: number,
  sortDirection: string
) => {
  return ihttps.get(
    `admin/announcements?page=${page}&size=${size}&sort=${sortDirection}`
  );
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

/** Pin an announcement for user. */
export const pinAnnouncement = async (id: number | string) => {
  return ihttps.put(`summary/announcements/${id}/pin`);
};
