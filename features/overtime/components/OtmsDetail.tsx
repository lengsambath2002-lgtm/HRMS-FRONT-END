'use client';
import { tx } from '@/lib/i18n/tableKm';
import { Input, Textarea } from '@nextui-org/react';
import React, { useEffect, useState } from 'react';
import { Button } from '@nextui-org/react';
import { addDays } from 'date-fns';
import {
  allOverTimeRuquest,
  overTimeRequestByID
} from '@/features/overtime/api/overTime';
import { Heading } from '@/components/ui/heading';
import { Separator } from '@/components/ui/separator';
import { useRouter } from 'next/navigation';
import { showToast } from '@/features/leave/api/leaveManage';
import { errorMessage } from '@/features/employees/api/management';

export default function HandleModify({ param, type }: any) {
  const [fuName, setFuName] = useState<any>('');
  const [position, setPosition] = useState<any>('');
  const [requestDate, setRequestDate] = useState<any>({});
  const [duration, setDuration] = useState<any>(0);
  const [dateOverTime, setDateOverTime] = useState<any>('');
  const [overTimeType, setOverTimeType] = useState<any>('');
  const [listReason, setListReason] = useState<any>('');
  const [endTime, setEndTime] = useState<Date>(new Date(0, 0, 0, 11, 45));
  const [startTime, setStartTime] = useState<Date>(new Date(0, 0, 0, 11, 45));
  const [totalElements, setTotalElement] = useState<number>(20);

  const router = useRouter();

  const handleCancel = () => {
    router.push('/admin/otms');
  };

  // Converts date to yyyy-mm-dd format
  function formatDate(date: any) {
    if (!(date instanceof Date)) {
      date = new Date(date);
    }
    return date.toISOString().split('T')[0];
  }

  function formatTime(timeString: any) {
    if (timeString instanceof Date) {
      // Convert Date to "HH:MM AM/PM"
      let hours = timeString.getHours();
      const minutes = timeString.getMinutes().toString().padStart(2, '0');
      const period = hours >= 12 ? 'PM' : 'AM';

      hours = hours % 12 || 12;
      const formattedHours = hours.toString().padStart(2, '0');

      return `${formattedHours}:${minutes} ${period}`;
    }

    // If the input is a number, convert it to a string
    if (typeof timeString === 'number') {
      timeString = timeString.toString();
    }

    if (typeof timeString === 'string' && timeString.includes(':')) {
      const parts = timeString.split(':');

      if (parts.length >= 2) {
        let [hour, minute] = parts;
        let period = 'AM';

        if (parseInt(hour, 10) >= 12) {
          period = 'PM';
          hour = (parseInt(hour, 10) % 12).toString().padStart(2, '0');
        } else {
          hour = (parseInt(hour, 10) === 0 ? '12' : hour).padStart(2, '0'); // Handle 0 hour as 12 AM
        }

        if (parts.length === 3) {
          const [second] = parts.slice(2);
          return `${hour}:${minute} ${period}`;
        }

        return `${hour}:${minute} ${period}`;
      }
    }
    throw new Error('Invalid input: expected a time string in HH:MM:SS format');
  }

  const [dataDate, setDataDate] = useState({
    from: formatDate(addDays(new Date(), 0)),
    to: formatDate(addDays(new Date(), 0))
  });

  useEffect(() => {
    const handleOverTimeDetail = async () => {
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
        handleViewDetail(param);
        return response;
      } catch (error) {
        return error;
      }
    };
    handleOverTimeDetail();
  }, []);

  const handleViewDetail = async (param: any) => {
    const request = param.empl_id;
    try {
      const response = await overTimeRequestByID(request);
      setFuName(response?.data?.payload?.user?.fullName); // Name
      setPosition(response?.data?.payload?.user?.position); // Position
      setListReason(response?.data?.payload?.reason); // Reason
      setOverTimeType(response?.data?.payload?.overTimeType); // Overtime type
      setRequestDate(response?.data?.payload?.requestDate);
      setDateOverTime(response?.data?.payload?.overtimeDate);
      setDuration(response?.data?.payload?.duration);
      setEndTime(response?.data?.payload?.endTime);
      setStartTime(response?.data?.payload?.startTime);
      return response;
    } catch (error) {
      showToast(`API Error: ${errorMessage(error)}`);
      // console.error('API Error:', error);
      return error;
    }
  };

  return (
    <>
      <div className="bg-gray-50 p-6">
        <Heading title={fuName} description={position} />
        <Separator />

        {/* Card Container */}
        <div className="mt-6 rounded-lg border border-default bg-background shadow-md">
          <div className="grid grid-cols-3 gap-6 p-6">
            {/* Labels Section */}
            <div className="flex flex-col space-y-6 text-small font-medium text-foreground/70">
              <p>{tx('Date Request')}</p>
              <p>{tx('Date OverTime')}</p>
              <p>{tx('Time Request')}</p>
              <p>{tx('OverTime Type')}</p>
              <p>{tx('Duration')}</p>
              <p>{tx('Reason')}</p>
            </div>

            {/* Inputs Section */}
            <div className="col-span-2 space-y-6">
              <Input
                value={requestDate}
                size="sm"
                variant="bordered"
                isDisabled
              />
              <Input
                value={dateOverTime}
                onChange={(date: any) => setDateOverTime(new Date(date))}
                size="sm"
                variant="bordered"
                isDisabled
              />
              <div className="flex gap-4">
                <Input
                  value={formatTime(startTime)}
                  size="sm"
                  variant="bordered"
                  isDisabled
                />
                <Input
                  value={formatTime(endTime)}
                  size="sm"
                  variant="bordered"
                  isDisabled
                />
              </div>
              <Input
                value={overTimeType}
                size="sm"
                variant="bordered"
                isDisabled
              />
              <Input value={duration} size="sm" variant="bordered" isDisabled />
              <Textarea
                value={listReason}
                size="sm"
                variant="bordered"
                isDisabled
              />
            </div>
          </div>

          {/* Actions Section */}
          <div className="flex justify-end gap-4 border-t border-default p-6">
            <Button
              color="default"
              onClick={handleCancel}
              className="rounded-md border border-gray-300 px-4 py-2 hover:bg-gray-200"
            >
              {tx('Cancel')}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
