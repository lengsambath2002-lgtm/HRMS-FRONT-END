import ihttps from './ihttp';

// Get organization by ID
export const getOrganizationById = async (organizationId: string) => {
  return ihttps.get(`organization/${organizationId}`);
};

// Get all organizations
export const getAllOrganizations = async () => {
  return ihttps.get('organization/all');
};

// Update organization location settings
export const updateOrganizationLocation = async (
  organizationId: string,
  locationData: {
    lat: number;
    lng: number;
    range: number;
  }
) => {
  return ihttps.put(`organization/${organizationId}`, locationData);
};
