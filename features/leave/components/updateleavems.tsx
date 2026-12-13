'use client';
import React, { useEffect, useState } from 'react';
import { Separator } from '@/components/ui/separator';
import { Heading } from '@/components/ui/heading';
import Image from 'next/image';
import { Input, Select, SelectItem, Textarea } from '@nextui-org/react';
import {
  getleavemsByID,
  showToast,
  upDateStatusLeave
} from '@/features/leave/api/leaveManage';
import { Button } from '@nextui-org/react';
import { useRouter } from 'next/navigation';

const Updateleavems = (name: any) => {
  const [leavemsDetailList, setleavemsDetailList] = useState<any>({});

  var [selectedStatus, setSelectedStatus] = useState(
    leavemsDetailList?.status || ''
  ); // Initialize state with the current status or an empty string

  const handleStatusChange = (event: any) => {
    setSelectedStatus(event.target.value); // Update the state with the selected value
  };

  const router = useRouter();

  //list
  const leaveDetaailList = async () => {
    const leaveId = name.param.empl_id;
    const userId = name.param.leave_id;
    try {
      const response = await getleavemsByID(leaveId, userId);
      setleavemsDetailList(response);
      // console.log('Response leave detail', response);
    } catch (e) {}
  };

  useEffect(() => {
    leaveDetaailList();
  }, [name.param.empl_id]);

  //Button Edit
  const handleEdit = async () => {
    const status = {
      status: selectedStatus
    };
    try {
      if (!name.param.empl_id || !name.param.leave_id) {
        throw new Error('Employee ID or Leave ID is missing');
      }
      // upDateStatusLeave(status, leaveIds): it was called with (leaveId, employeeId, status)
      const response: any = await upDateStatusLeave(status.status, [
        Number(name.param.leave_id)
      ]);

      if (response?.status === 200) {
        router.push('/admin/leavems');
      }

      // Handle the response as needed
      // If response data is nested, adjust accordingly
      // const transformedData = response?.data?.payload;
      // setleavemsDetailList(transformedData);
    } catch (e) {
      showToast(`Error updating status: ${e}`);
      // console.error('Error updating status:', e);
    }
  };

  return (
    <>
      <div>
        <div className="flex flex-col gap-3">
          <Separator />
          <div className="flex items-center gap-4">
            <div className="round-image-container">
              <Image
                src={leavemsDetailList?.user?.profilePhoto}
                alt="Profile Photo"
                width={100}
                height={80}
                className="rounded-full"
              />
            </div>
            <div>
              <Heading
                title={leavemsDetailList?.user?.fullName}
                description={leavemsDetailList?.user?.position}
              />
            </div>
          </div>
        </div>
      </div>
      <div className="flex items-center space-x-3">
        <span>Request Type:</span>
        <Input
          className={`max-w-xs`}
          size="sm"
          value={leavemsDetailList?.leaveType?.name}
          variant="faded"
        />
      </div>
      <div className="flex items-center space-x-10">
        <span>Start Date:</span>
        <Input
          className={`max-w-xs`}
          size="sm"
          value={leavemsDetailList?.startDate}
          variant="faded"
        />
        {/* </div> */}
      </div>
      <div className="flex items-center space-x-10">
        <span>Start Shift:</span>
        <Input
          className={`max-w-xs`}
          size="sm"
          value={leavemsDetailList?.startShift}
          variant="faded"
        />
      </div>
      <div className="flex items-center space-x-11">
        <span>End Date:</span>
        <Input
          className={`max-w-xs`}
          size="sm"
          value={leavemsDetailList?.endDate}
          variant="faded"
        />

        {/* </div> */}
      </div>
      <div className="flex items-center space-x-11">
        <span>End Shift:</span>
        <Input
          className={`max-w-xs`}
          size="sm"
          value={leavemsDetailList?.endShift}
          variant="faded"
        />
      </div>
      <div className="flex items-center space-x-12">
        <span>Duration:</span>
        <Input
          className={`max-w-xs`}
          size="sm"
          value={leavemsDetailList?.workDayFraction}
          variant="faded"
        />
      </div>
      <div className="flex items-center space-x-14">
        <span>Reason:</span>
        <Textarea
          className={`max-w-xs`}
          size="sm"
          style={{ maxWidth: '30rem' }}
          value={leavemsDetailList?.reason}
          variant="faded"
        />
      </div>
      <div className="flex items-center space-x-16">
        <span>Status:</span>
        <Select
          size="sm"
          className="max-w-xs"
          variant="faded"
          onChange={handleStatusChange}
          placeholder={leavemsDetailList?.status}
          defaultSelectedKeys={selectedStatus}
        >
          <SelectItem key="REQUEST" value="REQUEST">
            REQUEST
          </SelectItem>
          <SelectItem key="PENDING" value="PENDING">
            PENDING
          </SelectItem>
          <SelectItem key="ACCEPTED" value="ACCEPTED">
            ACCEPTED
          </SelectItem>
          <SelectItem key="REJECTED" value="REJECTED">
            REJECTED
          </SelectItem>
        </Select>
      </div>

      <div>
        <Button>Cancel</Button>
        <Button
          className="bg-primary text-white"
          style={{ margin: '10px' }}
          onClick={() => handleEdit()}
        >
          Save
        </Button>
      </div>
    </>
  );
};

export default Updateleavems;
