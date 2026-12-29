'use client';
import React, { useState, useEffect } from 'react';
import { useI18n } from '@/lib/i18n/LanguageProvider';

interface TimePickerWithSecondsProps {
  value: string;
  onChange: (value: string) => void;
  isOpen: boolean;
  onClose: () => void;
  placeholder?: string;
}

// Hour options (24-hour format)
const hourOptions = [
  '00',
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
  '17',
  '18',
  '19',
  '20',
  '21',
  '22',
  '23'
];

// Minute and second options
const minuteSecondOptions = [
  '00',
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
  '17',
  '18',
  '19',
  '20',
  '21',
  '22',
  '23',
  '24',
  '25',
  '26',
  '27',
  '28',
  '29',
  '30',
  '31',
  '32',
  '33',
  '34',
  '35',
  '36',
  '37',
  '38',
  '39',
  '40',
  '41',
  '42',
  '43',
  '44',
  '45',
  '46',
  '47',
  '48',
  '49',
  '50',
  '51',
  '52',
  '53',
  '54',
  '55',
  '56',
  '57',
  '58',
  '59'
];

const TimePickerWithSeconds: React.FC<TimePickerWithSecondsProps> = ({
  value,
  onChange,
  isOpen,
  onClose,
  placeholder = 'Select'
}) => {
  const { t } = useI18n();
  const [tempHour, setTempHour] = useState('00');
  const [tempMinute, setTempMinute] = useState('00');
  const [tempSecond, setTempSecond] = useState('00');

  // Parse current value to set initial state
  useEffect(() => {
    if (value) {
      const [hour, minute, second] = value.split(':');
      setTempHour(hour || '00');
      setTempMinute(minute || '00');
      setTempSecond(second || '00');
    }
  }, [value]);

  if (!isOpen) return null;

  const handleTimeSelect = (
    type: 'hour' | 'minute' | 'second',
    val: string
  ) => {
    if (type === 'hour') {
      setTempHour(val);
      const finalTime = `${val}:${tempMinute}:${tempSecond}`;
      onChange(finalTime);
    } else if (type === 'minute') {
      setTempMinute(val);
      const finalTime = `${tempHour}:${val}:${tempSecond}`;
      onChange(finalTime);
    } else {
      setTempSecond(val);
      const finalTime = `${tempHour}:${tempMinute}:${val}`;
      onChange(finalTime);
      onClose();
    }
  };

  return (
    <div className="absolute bottom-full left-1/2 z-50 mb-1 w-48 -translate-x-1/2 transform rounded-lg border border-gray-200 bg-white shadow-lg dark:bg-background">
      {/* Three column layout: Hours, Minutes, Seconds */}
      <div className="flex h-40">
        {/* Hours Column */}
        <div className="flex-1 border-r border-gray-200 dark:bg-background">
          <div className="h-8 border-b border-gray-200 bg-gray-50 px-2 py-1 text-center text-xs font-medium text-gray-600 dark:bg-background dark:text-white">
            {t('ui.hour')}
          </div>
          <div className="custom-scroll h-32 overflow-y-auto">
            {hourOptions.map((hour) => (
              <div
                key={hour}
                className={`cursor-pointer px-2 py-1 text-center text-sm ${
                  tempHour === hour
                    ? 'bg-blue-500 font-normal text-white'
                    : 'font-light hover:bg-gray-100 dark:bg-background'
                }`}
                onClick={() => handleTimeSelect('hour', hour)}
              >
                {hour}
              </div>
            ))}
          </div>
        </div>

        {/* Minutes Column */}
        <div className="flex-1 border-r border-gray-200 dark:bg-background">
          <div className="h-8 border-b border-gray-200 bg-gray-50 px-2 py-1 text-center text-xs font-medium text-gray-600 dark:bg-background dark:text-white">
            {t('ui.minute')}
          </div>
          <div className="custom-scroll h-32 overflow-y-auto">
            {minuteSecondOptions.map((minute) => (
              <div
                key={minute}
                className={`cursor-pointer px-2 py-1 text-center text-sm ${
                  tempMinute === minute
                    ? 'bg-blue-500 font-normal text-white'
                    : 'font-light hover:bg-gray-100 dark:bg-background'
                }`}
                onClick={() => handleTimeSelect('minute', minute)}
              >
                {minute}
              </div>
            ))}
          </div>
        </div>

        {/* Seconds Column */}
        <div className="flex-1 dark:bg-background">
          <div className="h-8 border-b border-gray-200 bg-gray-50 px-2 py-1 text-center text-xs font-medium text-gray-600 dark:bg-background dark:text-white">
            {t('ui.second')}
          </div>
          <div className="custom-scroll h-32 overflow-y-auto">
            {minuteSecondOptions.map((second) => (
              <div
                key={second}
                className={`cursor-pointer px-2 py-1 text-center text-sm ${
                  tempSecond === second
                    ? 'bg-blue-500 font-normal text-white'
                    : 'font-light hover:bg-gray-100 dark:bg-background'
                }`}
                onClick={() => handleTimeSelect('second', second)}
              >
                {second}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TimePickerWithSeconds;
