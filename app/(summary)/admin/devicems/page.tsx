'use client';

import { ScrollArea } from '@/components/ui/scroll-area';
import { Profile2User } from 'iconsax-react';
import { useEffect, useState } from 'react';
import { UserClient } from '@/components/tables/user-tables/client';
import debounce from 'lodash.debounce';
import toast from 'react-hot-toast';
import { fetchAllDevices } from '@/backend/deviceManage';

const Page = () => {
  const [isReload, setIsReload] = useState<boolean>(false);
  const [isLoadingFetchData, setIsLoadingFetchData] = useState<boolean>(true);
  const [deviceData, setDeviceData] = useState<any>([]);
  const refreshData = () => setIsReload(true);
  const showToast = debounce((message: string) => {
    toast.error(message);
  }, 100);

  const formatDateTime = (isoDate: string) => {
    const date = new Date(isoDate);
    const options: Intl.DateTimeFormatOptions = {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    };
    return date.toLocaleString('en-US', options);
  };
  const mapDeviceData = (device: any) => ({
    key: device.id.toString(),
    id: device.id.toString(),
    userId: device.userId,
    userName: device.username,
    internalId: device.internalId,
    device: `${device.model} | ${device.osType} ${device.osVersion}`,
    deviceId: device.deviceId,
    createdAt: formatDateTime(device.createdAt),
    status: device.status
  });
  const handleFetchDevices = async () => {
    setIsLoadingFetchData(true);
    try {
      const res = await fetchAllDevices();
      const mapped = res?.data?.payload?.map(mapDeviceData) || [];
      setDeviceData(mapped);
    } catch (error) {
      showToast('Failed to fetch device data');
    } finally {
      setIsLoadingFetchData(false);
    }
  };

  useEffect(() => {
    handleFetchDevices();
    setIsReload(false);
  }, [isReload]);

  // useEffect(() => {
  //   handleFetchDevices();
  // }, []);

  return (
    <div className="h-full">
      <div className="h-full flex-1 px-5 pt-5">
        <div className="z-1 sticky top-0 bg-white dark:bg-background">
          {/* <div className="flex items-center justify-between space-y-2">
          <h2 className="mb-3 text-center text-2xl font-bold sm:text-3xl">
            <span className="gradient-text mr-2">
              <span className="flex items-center gap-2 text-[#596AF4] dark:text-white">
                <Profile2User variant="Bold" size="32" />
                Device Management
              </span>
            </span>
          </h2>
        </div> */}
          <UserClient
            listType={{
              uid: deviceData,
              type: 'devicems'
            }}
            isLoadingFetchData={isLoadingFetchData}
            setIsReload={setIsReload}
            refreshData={refreshData}
          />
        </div>
      </div>
    </div>
  );
};

export default Page;
