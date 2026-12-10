import axios from 'axios';

// App-version store for the mobile app (NEXT_PUBLIC_APP_STORE_URL)
const KOSIGNSTORE_BASE = process.env.NEXT_PUBLIC_APP_STORE_URL || '';

export interface AppVersionRealDevelop {
  version_id: number;
  file_size: string;
  file_path: string;
  status: number;
}

export interface AppVersionItem {
  description: string;
  real: AppVersionRealDevelop | null;
  develop: AppVersionRealDevelop | null;
  version_number: string;
  user_upload: string;
  upload_date: string;
  user_id: number;
}

export interface ListPublicAppVersionResponse {
  status: boolean;
  message: string;
  data: {
    id: number;
    icon: string;
    ios: AppVersionItem[];
    aos: AppVersionItem[];
    app_name: string;
    app_of_company: string;
    is_public: boolean;
    user_access: number;
  };
}

export const listPublicAppVersion = async (params: {
  app_id: number;
  os_type: string;
}): Promise<ListPublicAppVersionResponse> => {
  const { data } = await axios.post<ListPublicAppVersionResponse>(
    `${KOSIGNSTORE_BASE}/list-public-app-version`,
    params,
    {
      headers: { 'Content-Type': 'application/json' },
      timeout: 15000
    }
  );
  return data;
};
