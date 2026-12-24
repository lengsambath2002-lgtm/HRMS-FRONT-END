import ihttps from '@/lib/api/ihttp';

/** The company's newest Board posts, for the Board card on Summary. */
export const getAllAnnouncementsForUser = async () => {
  const tid = localStorage.getItem('tid');
  return ihttps.get('summary/announcements/all', {
    headers: {
      Authorization: `Bearer ${tid}`
    }
  });
};
