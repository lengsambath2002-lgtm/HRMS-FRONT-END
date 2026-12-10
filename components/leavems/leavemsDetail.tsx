'use client';
import React, { useEffect, useState } from 'react';
import { Separator } from '@/components/ui/separator';
import { Heading } from '../ui/heading';
import Image from 'next/image';
import { Input, Select, SelectItem, Textarea } from '@nextui-org/react';
import { getleavemsByID } from '@/backend/leaveManage';

const LeaveMsDetail = (name: any) => {
  let [leavemsDetailList, setleavemsDetailList] = useState<any>({});
  const isEditMode = true; // Set this dynamically based on your logic
  const leaveDetaailList = async () => {
    const leaveId = name.param.empl_id;
    const userId = name.param.leave_id;
    try {
      const response = await getleavemsByID(leaveId, userId);
      setleavemsDetailList(response);
    } catch (e) {}
  };

  useEffect(() => {
    leaveDetaailList();
  }, [name.param.empl_id]);
  return (
    <>
      <div>
        <div className="flex flex-col gap-3">
          <Separator />
          <div className="flex items-center gap-4">
            <div className="round-image-container">
              <Image
                src={leavemsDetailList?.user?.profilePhoto}
                alt="Your Image Description"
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
        <Input
          className={`max-w-xs`}
          size="sm"
          value={leavemsDetailList?.status}
          variant="faded"
        />
      </div>
    </>
  );
};

export default LeaveMsDetail;
