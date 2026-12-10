import { tx } from '@/lib/i18n/tableKm';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Spinner
} from '@nextui-org/react';
import Image from 'next/image';
import { getAttendanceUserById } from '@/backend/attendances';

interface UserAttendanceDetailProps {
  isOpen: boolean;
  onClose: () => void;
  selectedId: number | null;
}

const UserAttendanceDetail: React.FC<UserAttendanceDetailProps> = ({
  isOpen,
  onClose,
  selectedId
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [attendanceDetails, setAttendanceDetails] = useState({
    departmentName: '',
    fuName: '',
    scanDate: '',
    checkInTime: '',
    statusCheckIn: '',
    checkOutTime: '',
    statusCheckOut: '', // This will hold the transformed status
    position: '',
    profilePhoto: ''
  });

  useEffect(() => {
    if (selectedId) {
      setIsLoading(true);

      const fetchAttendanceDetails = async () => {
        try {
          const response = await getAttendanceUserById(selectedId);
          const payload = response?.data?.payload;

          // Transform the checkOutStatus if needed
          const transformedCheckOutStatus =
            payload?.checkOutStatus === 'MISS_CHECK_OUT'
              ? 'Miss Check out'
              : payload?.checkOutStatus || '';

          const transformedCheckInStatus =
            payload?.checkInStatus === 'MISS_CHECK_IN' ? 'Miss check in' : '';

          // Update state with the fetched data and transformed checkOutStatus
          setAttendanceDetails({
            departmentName: payload?.user?.department?.name || '',
            fuName: payload?.user?.name || '',
            scanDate: payload?.date || '',
            checkInTime: payload?.check_In_Time || '',
            statusCheckIn: transformedCheckInStatus || '',
            checkOutTime: payload?.check_out_Time || '',
            statusCheckOut: transformedCheckOutStatus, // Set transformed value
            position: payload?.user?.position || '',
            profilePhoto: payload?.user?.profilePhoto || ''
          });
        } catch (error) {
          // console.error('Error fetching attendance details:', error);
        } finally {
          setIsLoading(false);
        }
      };

      fetchAttendanceDetails();
    }
  }, [selectedId]);

  const {
    departmentName,
    fuName,
    scanDate,
    checkInTime,
    statusCheckIn,
    checkOutTime,
    statusCheckOut,
    position,
    profilePhoto
  } = attendanceDetails;

  return (
    <Modal isOpen={isOpen} onOpenChange={onClose}>
      <ModalContent>
        <>
          <ModalHeader className="text-center text-xl font-bold text-gray-700">
            {tx('Attendance Details')}
          </ModalHeader>

          <ModalBody>
            {isLoading ? (
              <div className="flex h-40 items-center justify-center">
                <Spinner size="lg" />
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex flex-col items-center gap-4">
                  <div
                    className="overflow-hidden rounded-full shadow-md"
                    style={{ width: '120px', height: '120px' }}
                  >
                    {profilePhoto ? (
                      <Image
                        alt="User Profile"
                        src={profilePhoto}
                        width={120}
                        height={120}
                        style={{ objectFit: 'cover' }}
                      />
                    ) : (
                      // <img
                      //   alt="Default Profile"
                      //   src="https://i.pravatar.cc/150?u=a042581f4e29026704d"
                      //   width={120}
                      //   height={120}
                      // />
                      <Image
                        alt="Default Profile"
                        src="https://i.pravatar.cc/150?u=a042581f4e29026704d"
                        width={120}
                        height={120}
                        style={{ objectFit: 'cover' }}
                      />
                    )}
                  </div>
                  <div className="text-center">
                    <h2 className="text-lg font-bold text-gray-800">
                      {fuName}
                    </h2>
                    <p className="text-sm text-gray-500">{position}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {[
                    { label: 'Department', value: departmentName },
                    { label: 'Scan Date', value: scanDate },
                    { label: 'Check-In Time', value: checkInTime },
                    { label: 'Status Check-In', value: statusCheckIn },
                    { label: 'Check-Out Time', value: checkOutTime },
                    { label: 'Status Check-Out', value: statusCheckOut }
                  ].map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border bg-gray-50 p-3 shadow-sm"
                    >
                      <h3 className="text-sm font-semibold text-gray-500">
                        {item.label}
                      </h3>
                      <p className="text-md text-gray-800">{item.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </ModalBody>

          <ModalFooter>
            <Button
              size="sm"
              radius="none"
              color="primary"
              className="w-full bg-blue-500"
              onPress={onClose}
            >
              {tx('Close')}
            </Button>
          </ModalFooter>
        </>
      </ModalContent>
    </Modal>
  );
};

export default UserAttendanceDetail;
