'use client';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Setting4 } from 'iconsax-react';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { workHoursOptions } from '@/app/mock/workhours';
import { Separator } from '@/components/ui/separator';
import Image from 'next/image';
import telegram_pic from '../../../../public/telegram.svg';
import CompanyLeaveTypes from '@/components/settings/CompanyLeaveTypes';
import CompanyBranding from '@/components/settings/CompanyBranding';

const Page = () => {
  const attendance = {
    annual_leave_available: 19,
    sick_leave_taken: null,
    sick_leave_available: 7,
    special_leave_available: 7,
    annual_leave_taken: null,
    special_leave_taken: null,
    overtime_total: 40,
    overtime_available: 25
  };

  function formatAnnualLeave(annualLeave: any) {
    const leaveAvailable = annualLeave ?? 0;
    const isNegative = leaveAvailable < 0;
    const colorClass = isNegative ? 'text-red-500' : 'text-[#596AF4]';
    const sign = isNegative ? '-' : '+';
    const absoluteValue = Math.abs(leaveAvailable);

    return { colorClass, sign, absoluteValue };
  }

  // Usage in JSX
  const { colorClass, sign, absoluteValue } = formatAnnualLeave(
    attendance?.annual_leave_available
  );

  return (
    <ScrollArea className="h-full">
      <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
        <div className="flex items-center justify-between space-y-2">
          <h2 className="mb-3 text-center text-2xl font-bold sm:text-3xl">
            <span className="gradient-text mr-2">
              <span className="flex items-center gap-2 text-[#596AF4] dark:text-white">
                <Setting4 variant="Bold" size="32" />
                Settings & Policies
              </span>
            </span>
          </h2>
        </div>

        <Separator />
        <div className="pt-1 text-xl font-semibold">Work Hours</div>
        <p className="text-sm">
          {`This sets the default work hours for your company employees. Changes
            here will affect everyone's work shift. For individual adjustments,
            please use the User Management section.`}
        </p>

        <div className="flex items-center gap-1 pb-3">
          <Select>
            <SelectTrigger className="w-[380px]">
              <SelectValue placeholder="Select work hours" />
            </SelectTrigger>
            <SelectContent>
              {workHoursOptions.map((group) => (
                <SelectGroup key={group.label}>
                  <SelectLabel>{group.label}</SelectLabel>
                  {group.options.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>

          <Button className="h-[34px] rounded-md bg-[#596AF4] text-white">
            Save
          </Button>
        </div>
        <Separator />

        <div className="text-xl font-semibold">Company Branding</div>
        <p className="text-sm">Your logo and colour appear at the top of every page for everyone in your company.</p>
        <CompanyBranding />
        <Separator />

        <div className="text-xl font-semibold">Leave Types</div>
        <p className="text-sm">
          Choose which leave types your company offers and how many days a year a new employee
          gets. These settings apply to your company only.
        </p>
        <CompanyLeaveTypes />
        <Separator />

        <div className="text-xl font-semibold">App Integrations</div>
        <div className="text-sm">
          <p>
            <strong>{`Automate report wizardry`}</strong>{' '}
            {`with monthly dispatches that materialize in inboxes like clockwork. `}
            <strong>{`Digitize attendance rituals`}</strong>{' '}
            {`through cutting-edge scanning tech, banishing manual check-ins to history. `}
            <strong>{`Command-line attendance sorcery`}</strong>{' '}
            {`summons company-wide insights at your fingertips. `}
            <strong>{`AI-driven schedule alchemy`}</strong>{' '}
            {`transmutes chaotic timetables into productivity gold.`}
          </p>
        </div>
        <div className="flex w-1/2 items-center justify-between rounded-xl border p-3">
          <div className="flex items-center gap-3">
            <Image
              height={50}
              width={50}
              alt="NextUI hero Image"
              className="rounded-full"
              src={telegram_pic}
            />
            <div className="flex flex-col ">
              <p className="text-base font-semibold">Telegram</p>
              <p className="text-sm">Get Notify with Telegram</p>
            </div>
          </div>
          <Button
            className="h-[34px] rounded-md bg-[#596AF4] text-white"
            onClick={() => {
              window.open(
                'https://t.me/notify_b2b_bot',
                '_blank',
                'noopener,noreferrer'
              );
            }}
          >
            Connect
          </Button>
        </div>
        <div className="pb-1"></div>
        <Separator />
      </div>
    </ScrollArea>
  );
};

export default Page;
