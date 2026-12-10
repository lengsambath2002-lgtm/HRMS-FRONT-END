'use client';
import { tx } from '@/lib/i18n/tableKm';
import React, { useEffect, useState } from 'react';
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import { allOverTimeRuquest, deleteOverTime } from '@/backend/overTime';
import { addDays } from 'date-fns';

export default function DeleteOverTime(
  { param, type }: any,
  {
    isOpen,
    setIsOpen
  }: {
    isOpen: boolean;
    setIsOpen: any;
  }
) {
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const closeModal = () => setIsOpen(false); // Function to close the modal

  function formatDate1(date: any) {
    if (!(date instanceof Date)) {
      date = new Date(date); // Convert to Date object if it's not already
    }
    return date.toISOString().split('T')[0];
  }

  const [dateList, setDateList] = useState<any>([]);

  const [dataDate, setDataDate] = useState({
    from: formatDate1(addDays(new Date(), -31)), // 30 days before today
    to: formatDate1(addDays(new Date(), 0)) //today
  });

  const [overtimeData, setOvertimeData] = useState<any>([]);

  const [totalElements, setTotalElement] = useState<any>();

  function formatDate(dateString: any) {
    const [year, month, day] = dateString.split('-');
    return `${day.padStart(2, '0')}-${month.padStart(2, '0')}-${year}`;
  }

  function mapDataOver(apiResponse: any) {
    const { requestDate, id, user, duration, reason, status } = apiResponse;
    return {
      id: user,
      department: user?.department?.name || 'Unknown Department',
      requestDate: formatDate(requestDate),
      duration: duration || '0h0m',
      leaveId: id,
      reason: reason,
      status: status
    };
  }

  useEffect(() => {
    const handleOverTimeList = async () => {
      if (!dataDate.from || !dataDate.to) {
        // console.error('Start date or end date is undefined.');
        return;
      }
      const request = {
        startDate: dataDate.from,
        endDate: dataDate.to,
        pageable: {
          page: 0,
          size: totalElements || 20,
          sort: ['']
        }
      };
      try {
        const response = await allOverTimeRuquest(request);
        const mapedData = response?.data?.payload?.content.map(mapDataOver);
        setOvertimeData(mapedData);
        setTotalElement(response?.data?.totalElements || 20);
        setDateList(response?.data?.payload?.content);
        return response;
      } catch (error) {
        return error;
      }
    };
    handleOverTimeList();
  }, [dataDate, totalElements]);

  const handleDeleteOverTime = async () => {
    const overTimeRequestId = '';
    const userId = '';
    try {
      const response = await deleteOverTime(overTimeRequestId);
      return response;
    } catch (error) {
      return error;
    }
  };

  const handleClose = () => {
    setIsDeleteModalOpen(false);
  };

  return (
    <>
      {/* Modle delete */}
      {isDeleteModalOpen && (
        <Modal isOpen={isOpen} onClose={closeModal} style={{ width: '500px' }}>
          <ModalContent>
            <>
              <ModalHeader className="flex flex-col gap-1">
                {tx('Are you sure you want to delete this')}
              </ModalHeader>
              <ModalBody>
                <p
                  style={{
                    flex: '1',
                    display: 'flex',
                    flexDirection: 'column',
                    margin: 'auto 6px'
                  }}
                >
                  This action will delete.<br></br>
                  {tx('You can not undo this action.')}
                </p>
              </ModalBody>
              <ModalFooter>
                <div
                  className="flex items-center gap-4"
                  // style={{ width: '155px' }}
                >
                  <Button size="sm" onClick={handleClose}>
                    {tx('No')}
                  </Button>
                  <Button
                    size="sm"
                    // style={{ background: 'rgb(255 71 91)' }}
                    color="primary"
                    className="rounded-md border border-gray-300 px-4 py-2 hover:bg-gray-200"
                    onClick={() => handleDeleteOverTime()}
                    isLoading={isLoading}
                  >
                    {tx('Yes')}
                  </Button>
                </div>
              </ModalFooter>
            </>
          </ModalContent>
        </Modal>
      )}
    </>
  );
}
