import { tx } from '@/lib/i18n/tableKm';
import { getApprover } from '@/features/requests/api/managerapproved';
import {
  overTimeRequestByID,
  updateOvertime
} from '@/features/overtime/api/overTime';
import { errorMessage } from '@/features/employees/api/management';
import { parseDate } from '@internationalized/date';
import toast from 'react-hot-toast';
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  DatePicker,
  Textarea,
  Select,
  SelectItem
} from '@nextui-org/react';
import { useEffect, useState } from 'react';
import { showToast } from '@/features/leave/api/leaveManage';

const ModalComponent = ({
  isOpen,
  //isClose,
  setIsOpen,
  param,
  setIsReload
}: {
  isOpen: boolean;
  //isClose:any
  setIsOpen: any;
  param: any;
  setIsReload: (value: boolean) => void;
}) => {
  const [leaveDetailList, setleaveDetailList] = useState<any>();

  const handleListOT = async () => {
    try {
      const response = await overTimeRequestByID(param);
      var transformedData = response?.data.payload;
      setleaveDetailList(transformedData);

      return response;
    } catch (error) {
      return error;
    }
  };
  useEffect(() => {
    handleListOT();
  }, [param]);

  const [startTime, setStartTime] = useState<any>();
  const [endTime, setEndTime] = useState<any>();

  const [hours, setHours] = useState('');
  const [minutes, setMinutes] = useState('');
  const [hours2, setHours2] = useState('');
  const [minutes2, setMinutes2] = useState('');

  useEffect(() => {
    if (leaveDetailList) {
      setStartTime(leaveDetailList.startTime);
      setEndTime(leaveDetailList.endTime);
    }
  }, [leaveDetailList]);

  useEffect(() => {
    if (startTime) {
      const [startHours, startMinutes] = startTime.split(':'); // Split the time
      const [endHours, endMinutes] = endTime.split(':'); // Split the time
      setHours(startHours);
      setHours(startHours);
      setMinutes(startMinutes);
      setHours2(endHours);
      setMinutes2(endMinutes);
    }
  }, [startTime, endTime]);

  const handleTimeChange = (e: any, type: any) => {
    const newValue = e.target.value;

    if (type === 'start') {
      setStartTime(newValue);
    } else if (type === 'end') {
      setEndTime(newValue);
    }
  };
  //close Modal
  const closeModal = () => setIsOpen(false);
  //CurrentDate
  const [currentDate, setCurrentDate] = useState('');
  useEffect(() => {
    // Create a new Date object
    const now = new Date();

    // Format the date to YYYY-MM-DD
    const formattedDate = now.toISOString().split('T')[0];

    // Set the formatted date in state
    setCurrentDate(formattedDate);
  }, []);

  const handleInputTextChange = (e: any) => {
    const newValue = e.target.value;
    const defaultValue = leaveDetailList.reason;

    if (newValue === '') {
      setleaveDetailList((prevState: any) => ({
        ...prevState,
        reason: defaultValue
      }));
    } else {
      setleaveDetailList((prevState: any) => ({
        ...prevState,
        reason: newValue
      }));
    }
  };

  const handleselectOption = (e: any) => {
    const newSelectVal = e.target.value;
    const defaultVal = leaveDetailList.overTimeType;
    if (newSelectVal === '') {
      setleaveDetailList((prevState: any) => ({
        ...prevState,
        overTimeType: defaultVal
      }));
    } else {
      setleaveDetailList((prevState: any) => ({
        ...prevState,
        overTimeType: newSelectVal
      }));
    }
  };

  const [approvedata, setData] = useState<any>([]);
  const [referancedata, setreference] = useState<any>('');
  useEffect(() => {
    const fetchManagerApprover = async () => {
      try {
        const response = await getApprover('OVERTIME');
        const payload = response.data.payload;
        const referrenceId = payload.referrerLoginId.loginId;
        const mappedManagers = payload?.managers?.map((manager: any) => ({
          managerId: manager.managerId,
          managerName: manager.managerName,
          loginId: manager.loginId,
          relationshipType: manager.relationshipType,
          fullName: '', // Empty as per requirement
          position: '', // Empty as per requirement
          department: '' // Empty as per requirement
        }));
        const newPayload = [...(mappedManagers || [])];
        setData(newPayload);
        setreference(referrenceId);
      } catch (error) {
        showToast(`Error fetching manager approver: ${error}`);
        // console.error('Error fetching manager approver:', error);
      } finally {
      }
    };

    fetchManagerApprover();
  }, []);
  const [approvedmanager, setapprovedmanager] = useState<any>([]);
  useEffect(() => {
    if (approvedata && approvedata.length > 0) {
      const loginIds = approvedata.map((data: any) => data.loginId);
      setapprovedmanager(loginIds);
    }
  }, [approvedata]);

  const handleUpdate = async () => {
    const requsetBody = {
      requestDate: currentDate,
      overtimeDate: leaveDetailList.requestDate,
      reason: leaveDetailList.reason,
      overTimeType: leaveDetailList.overTimeType,
      approverLoginId: approvedmanager,
      referrerLoginIds: referancedata,
      start_time: {
        hour: hours,
        minute: minutes
      },
      end_time: {
        hour: hours2,
        minute: minutes2
      }
    };
    const overtime_overtime_request_id = param;
    try {
      // the admin update endpoint (type and times); it returns the error instead of throwing
      const response: any = await updateOvertime(
        Number(overtime_overtime_request_id),
        {
          overTimeType: requsetBody.overTimeType,
          start_time: {
            hour: Number(requsetBody.start_time.hour),
            minute: Number(requsetBody.start_time.minute)
          },
          end_time: {
            hour: Number(requsetBody.end_time.hour),
            minute: Number(requsetBody.end_time.minute)
          }
        }
      );
      if (response instanceof Error || response?.isAxiosError) {
        showToast(errorMessage(response, 'Could not update the overtime.'));
        return;
      }
      toast.success('Overtime updated');
      setIsReload(true);
      setIsOpen(false);
    } catch (error) {
      setIsReload(false);
      showToast(`Error updating overtime: ${error}`);
      // console.error('Error adding overtime:', error);
    }
  };

  if (!leaveDetailList) return <></>;
  return (
    <>
      <Modal
        isOpen={isOpen} //isModalClose
        onClose={closeModal}
        size={'2xl'}
      >
        <ModalContent>
          {(closeModal) => (
            <>
              <ModalHeader className="flex flex-col gap-1">
                {tx('Update OverTime')}
              </ModalHeader>
              <ModalBody>
                <p>{tx('Date')}</p>
                <DatePicker
                  // two copies of @internationalized/date are installed (ours and NextUI's), so
                  // their CalendarDate types do not match although the objects are the same
                  value={
                    (leaveDetailList?.requestDate
                      ? parseDate(leaveDetailList?.requestDate)
                      : undefined) as any
                  }
                  onChange={(value: any) => {
                    if (!value) {
                      // console.error('Date is null or undefined');
                      return;
                    }

                    let formattedDate;
                    try {
                      // Convert to string and split ISO date
                      const dateString = value.toString();
                      formattedDate = dateString.split('T')[0];
                    } catch (error) {
                      showToast(`Error formatting date: ${error}`);
                      // console.error('Error formatting date:', error);
                      return;
                    }

                    setleaveDetailList({
                      ...leaveDetailList,
                      requestDate: formattedDate
                    });
                  }}
                />
                <div style={{ marginBottom: '15px' }}>
                  <label
                    style={{
                      fontWeight: 'bold',
                      marginBottom: '5px',
                      display: 'block',
                      color: '#333'
                    }}
                    htmlFor="time"
                  >
                    Time
                  </label>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <input
                      type="time"
                      style={{
                        flex: '1',
                        padding: '8px',
                        border: '1px solid #ccc',
                        borderRadius: '5px',
                        fontSize: '14px'
                      }}
                      defaultValue={leaveDetailList.startTime}
                      value={startTime}
                      onChange={(e) => handleTimeChange(e, 'start')}
                    />
                    <input
                      type="time"
                      style={{
                        flex: '1',
                        padding: '8px',
                        border: '1px solid #ccc',
                        borderRadius: '5px',
                        fontSize: '14px'
                      }}
                      defaultValue={leaveDetailList.endTime}
                      value={endTime}
                      onChange={(e) => handleTimeChange(e, 'end')}
                    />
                  </div>
                </div>
                <p>{tx('Reason')}</p>
                <Textarea
                  variant="faded"
                  disableAnimation
                  disableAutosize
                  classNames={{
                    input: 'resize-y min-h-[80px]'
                  }}
                  defaultValue={leaveDetailList.reason}
                  onChange={handleInputTextChange}
                />
                <Select
                  size="md"
                  className="w-full"
                  placeholder={tx('Please Select Type')}
                  variant="faded"
                  defaultSelectedKeys={[leaveDetailList?.overTimeType]}
                  onChange={handleselectOption}
                >
                  <SelectItem key="WEEK_DAY" value="WEEK_DAY">
                    Weekday
                  </SelectItem>
                  <SelectItem key="HOLIDAY" value="HOLIDAY">
                    {tx('Holiday')}
                  </SelectItem>
                  <SelectItem key="WEEKEND" value="WEEKEND">
                    Weekend
                  </SelectItem>
                </Select>
              </ModalBody>
              <ModalFooter>
                <Button
                  size="sm"
                  color="default"
                  className="rounded-md border border-gray-300 px-4 py-2 hover:bg-gray-200"
                  onPress={closeModal}
                >
                  Cancle
                </Button>
                <Button
                  size="sm"
                  color="primary"
                  className="hover:bg-primary-dark rounded-md bg-primary px-4 py-2 text-white shadow focus:ring-primary"
                  onClick={handleUpdate}
                >
                  {tx('Update')}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
};

export default ModalComponent;
