'use client';

import { Slottable } from '@radix-ui/react-slot';
import { title } from 'node:process';

export const listConfigs: any = {
  /* ----- My leaves ----- */
  leave: {
    columns: [
      //...baseColumns,
      { name: 'NAME', uid: 'id', sortable: true },
      { name: 'APPLIED DATE', uid: 'appliedDate', sortable: true },
      { name: 'START DATE', uid: 'startDate', sortable: true },
      { name: 'END DATE', uid: 'endDate', sortable: true },
      { name: 'DAY', uid: 'workDayFraction' },
      { name: 'TYPE', uid: 'leaveTypeId' },
      { name: 'STATUS', uid: 'status', sortable: true },
      // { name: 'MANAGER 1', uid: 'manager1', sortable: true },
      // { name: 'MANAGER 2', uid: 'manager2', sortable: true },
      { name: 'REASON', uid: 'reason', sortable: true },
      { name: 'ACTIONS', uid: 'actions' }
    ],
    initialVisibleColumns: [
      'appliedDate',
      'startDate',
      'endDate',
      'workDayFraction', //Shows the duration of the leave
      'endShift',
      'status',
      // 'manager1',
      // 'manager2',
      'reason',
      'actions',
      'leaveTypeId'
    ],
    statusOptions: [
      { name: 'All', uid: 'All' },
      { name: 'Request', uid: 'REQUEST' },
      { name: 'Pending', uid: 'PENDING' },
      { name: 'Accepted', uid: 'ACCEPTED' },
      { name: 'Rejected', uid: 'REJECTED' }
    ]
  },

  /* ----- Leave management ----- */
  leavems: {
    columns: [
      // { name: '', uid: 'checkbox', sortable: true },
      { name: 'ID CARD', uid: 'internalId', sortable: true },
      { name: 'NAME', uid: 'id', sortable: true },
      { name: 'APPLIED DATE', uid: 'appliedDate', sortable: true },
      { name: 'START DATE', uid: 'startDate', sortable: true },
      { name: 'END DATE', uid: 'endDate', sortable: true },
      { name: 'DAY', uid: 'workDayFraction', sortable: true },
      { name: 'TYPE', uid: 'leaveTypeId' },
      { name: 'STATUS', uid: 'status', sortable: true },
      // { name: 'MANAGER 1', uid: 'manager1', sortable: true },
      // { name: 'MANAGER 2', uid: 'manager2', sortable: true },
      { name: 'REASON', uid: 'reason', sortable: true }
      // { name: 'FILE', uid: 'file', sortable: false }
      // { name: 'ACTIONS', uid: 'actions' }
      // { name: 'DEPARTMENT', uid: 'department', sortable: true },
      // { name: 'REASON', uid: 'reason', sortable: true },
      // { name: 'ACTIONS', uid: 'actions' }
    ],
    initialVisibleColumns: [
      // 'checkbox',
      'internalId',
      'id',
      'appliedDate',
      'startDate',
      'endDate',
      'workDayFraction',
      'leaveTypeId',
      'status',
      'reason'
      // 'manager1',
      // 'manager2',
      // 'file'
      // 'actions'
    ],
    statusOptions: [
      { name: 'All', uid: 'All' },
      { name: 'Request', uid: 'REQUEST' },
      { name: 'Pending', uid: 'PENDING' },
      { name: 'Accepted', uid: 'ACCEPTED' },
      { name: 'Rejected', uid: 'REJECTED' }
    ]
  },

  /* ----- Overtime management ----- */
  otms: {
    columns: [
      { name: 'ID CARD', uid: 'internalId', sortable: true },
      { name: 'NAME', uid: 'id', sortable: true },
      { name: 'APPLIED DATE', uid: 'requestDate', sortable: true },
      { name: 'OVERTIME DATE', uid: 'overtimeDate', sortable: true },
      { name: 'START TIME', uid: 'startTime', sortable: true },
      { name: 'END TIME', uid: 'endTime', sortable: true },
      { name: 'HOUR', uid: 'duration', sortable: true },
      { name: 'TYPE', uid: 'overTimeType', sortable: true },
      { name: 'STATUS', uid: 'status', sortable: true },
      // { name: 'MANAGER 1', uid: 'manager1', sortable: true },
      // { name: 'MANAGER 2', uid: 'manager2', sortable: true },
      // { name: 'DEPARTMENT', uid: 'department', sortable: true },
      { name: 'REASON', uid: 'reason', sortable: true }
      // { name: 'ACTIONS', uid: 'actions' }
    ],
    initialVisibleColumns: [
      'internalId',
      'id',
      'requestDate',
      'overtimeDate',
      'startTime',
      'endTime',
      'duration',
      'overTimeType',
      'status',
      // 'manager1',
      // 'manager2',
      // 'department',
      'reason'
      // 'actions'
    ],
    statusOptions: [
      { name: 'All', uid: 'All' },
      { name: 'Request', uid: 'REQUEST' },
      { name: 'Pending', uid: 'PENDING' },
      { name: 'Accepted', uid: 'ACCEPTED' },
      { name: 'Rejected', uid: 'REJECTED' }
    ]
  },
  /* ----- Attendance management ----- */
  attms: {
    columns: [
      { name: 'NAME', uid: 'id', sortable: true },
      { name: 'ID CARD', uid: 'internalId', sortable: true },
      { name: 'DEPARTMENT', uid: 'departmentName', sortable: true },
      {
        name: 'LATE (1~5)',
        uid: 'totLateIn1_5',
        sortable: true,
        title: 'Late Check-in 1 to 5 minutes'
      },
      { name: 'LATE TIME (1~5)', uid: 'totLateTime1_5', sortable: true },
      { name: 'LATE (5~15)', uid: 'totLateIn5_15', sortable: true },
      { name: 'LATE TIME (5~15)', uid: 'totLateTime5_15', sortable: true },
      { name: 'LATE (15~60)', uid: 'totLateIn15_60', sortable: true },
      { name: 'LATE TIME (15~60)', uid: 'totLateTime15_60', sortable: true },
      { name: 'LATE > 60', uid: 'totLateInOver_60', sortable: true },
      {
        name: 'LATE TIME > 60',
        uid: 'totLateTimeOver_60',
        sortable: true
      },
      { name: 'MISS IN', uid: 'totMissIn' },
      { name: 'EARLY (1~5)', uid: 'totEarlyOut1_5', sortable: true },
      { name: 'EARLY TIME (1~5)', uid: 'totEarlyOutTime1_5', sortable: true },
      { name: 'EARLY (5~15)', uid: 'totEarlyOut5_15', sortable: true },
      { name: 'EARLY TIME (5~15)', uid: 'totEarlyOutTime5_15', sortable: true },
      { name: 'EARLY (15~60)', uid: 'totEarlyOut15_60', sortable: true },
      {
        name: 'EARLY TIME (15~60)',
        uid: 'totEarlyOutTime15_60',
        sortable: true
      },
      { name: 'EARLY > 60', uid: 'totEarlyOutOver_60', sortable: true },
      {
        name: 'EARLY TIME > 60',
        uid: 'totEarlyOutTimeOver_60',
        sortable: true
      },
      // { name: 'EARLY OUT TIME', uid: 'totEarlyOutTime' },
      { name: 'MISS OUT', uid: 'totMissOut' },
      { name: 'TOTAL PENALTY', uid: 'totPenalty' }
      // { name: 'EARLY OUT', uid: 'totEarlyOut' }
      // { name: 'Remarks', uid: 'remarks', sortable: true }
    ],
    initialVisibleColumns: [
      'id',
      'internalId',
      'departmentName',
      'totLateIn1_5',
      'totLateTime1_5',
      'totLateIn5_15',
      'totLateTime5_15',
      'totLateIn15_60',
      'totLateTime15_60',
      'totLateInOver_60',
      'totLateTimeOver_60',
      'totMissIn',
      // 'totEarlyOut',
      // 'totEarlyOutTime',
      'totEarlyOut1_5',
      'totEarlyOutTime1_5',
      'totEarlyOut5_15',
      'totEarlyOutTime5_15',
      'totEarlyOut15_60',
      'totEarlyOutTime15_60',
      'totEarlyOutOver_60',
      'totEarlyOutTimeOver_60',
      'totMissOut',
      'totPenalty'
      // 'reason'
    ],
    statusOptions: [
      { name: '1 ~ 5 (min)', uid: 'IMMEDIATE' },
      { name: 'Late < 15min', uid: 'FIFTEEN_MIN' },
      { name: 'Late 15min - 1h', uid: 'THIRTY_MIN' },
      { name: 'Late > 1h', uid: 'ONE_HOUR' }
    ]
  },
  /* ----- Leave Balance ----- */
  leavebalances: {
    columns: [
      // { name: 'Identifier', uid: 'identifier', sortable: true },
      // { name: 'Last name', uid: 'lastName', sortable: true },
      // { name: 'First name', uid: 'firstName', sortable: true },
      { name: 'ID Card', uid: 'internalId', sortable: true },
      { name: 'Full Name', uid: 'fullName', sortable: true },
      { name: 'Date hired', uid: 'hiredDate', sortable: true },
      { name: 'Position', uid: 'position' },
      { name: 'Annual Leave', uid: 'annualLeave', sortable: true },
      { name: 'Maternity leave', uid: 'maternityLeave', sortable: true },
      {
        name: 'Special Leave : deduct from AL first',
        uid: 'specialLeave',
        sortable: true
      },
      {
        name: 'Sick Leave:3 days up with certificate',
        uid: 'sickLeave',
        sortable: true
      },
      { name: 'work related leave', uid: 'workRelatedLeave', sortable: true }
    ],
    initialVisibleColumns: [
      'identifier',
      'internalId',
      // 'lastName',
      // 'firstName',
      'fullName',
      'hiredDate',
      'position',
      'annualLeave',
      'maternityLeave',
      'specialLeave',
      'sickLeave',
      'workRelatedLeave'
    ],
    statusOptions: [
      { name: '10', uid: '10' },
      { name: '25', uid: '25' },
      { name: '50', uid: '50' },
      { name: 'Show all', uid: 'Show all' }
    ]
  },

  /* ----- My attendance ----- */
  attendance: {
    columns: [
      { name: 'DATE', uid: 'date', sortable: true },
      { name: 'DAY OF WEEK', uid: 'dayOfWeek', sortable: true },
      { name: 'WORK TIME', uid: 'workTime', sortable: true },
      { name: 'CHECK IN', uid: 'checkIn', sortable: true },
      { name: 'LATE TIME', uid: 'lateTime', sortable: true },
      { name: 'STATUS-IN', uid: 'checkInStatus', sortable: true },
      { name: 'CHECK OUT', uid: 'checkOut', sortable: true },

      { name: 'EARLY OUT TIME', uid: 'earlyOutTime', sortable: true },
      { name: 'STATUS-OUT', uid: 'checkOutStatus', sortable: true },
      { name: 'REASON', uid: 'reason', sortable: true },
      { name: 'REMARK DAY', uid: 'dayIs', sortable: true }
    ],
    initialVisibleColumns: [
      'date',
      'dayOfWeek',
      'workTime',
      'checkIn',
      'lateTime',
      'checkInStatus',
      'checkOut',
      'earlyOutTime',
      'checkOutStatus',
      'reason',
      'dayIs'
    ],
    statusOptions: [
      { name: 'All', uid: 'All' },
      { name: 'Missed Check In', uid: 'Missed Check In' },
      { name: 'Late Check In', uid: 'Late Check In' },
      { name: 'Missed Check Out', uid: 'Missed Check Out' },
      { name: 'Early Check Out', uid: 'Early Check Out' },
      { name: 'Normal', uid: 'Normal' }
    ]
  },

  /* ----- My overtime ----- */
  overtime: {
    columns: [
      { name: 'APPLIED DATE', uid: 'requestDate', sortable: true },
      { name: 'OVERTIME DATE', uid: 'overtimeDate', sortable: true },
      { name: 'HOUR', uid: 'duration', sortable: true },
      { name: 'TYPE', uid: 'overTimeType', sortable: true },
      { name: 'STATUS', uid: 'status', sortable: true },
      // { name: 'MANAGER 1', uid: 'manager1', sortable: true },
      // { name: 'MANAGER 2', uid: 'manager2', sortable: true },
      { name: 'REASON', uid: 'reason', sortable: true },
      // { name: 'STARTTIME', uid: 'startTime' },
      // { name: 'ENDTIME', uid: 'endTime' },
      { name: 'ACTIONS', uid: 'actions' }
    ],
    initialVisibleColumns: [
      'overtimeDate',
      'requestDate',
      'duration',
      'overTimeType',
      // 'manager1',
      // 'manager2',
      'reason',
      'status',
      // 'startTime',
      // 'endTime',
      'actions'
    ],
    statusOptions: [
      { name: 'All', uid: 'All' },
      { name: 'Accept', uid: 'accept' },
      { name: 'Reject', uid: 'reject' },
      { name: 'Request', uid: 'request' }
    ]
  },

  /* ----- User management ----- */
  ums: {
    columns: [
      // ...baseColumns,
      { name: 'NAME', uid: 'id', sortable: true },
      { name: 'ID CARD', uid: 'internalId', sortable: true },
      { name: 'DEPARTMENT', uid: 'department', sortable: true },
      { name: 'POSITION', uid: 'position', sortable: true },
      { name: 'MANAGER', uid: 'manager', sortable: true },
      // { name: 'SECOND MANAGER', uid: 'secondManager', sortable: true },
      // { name: 'PHONE NUMBER', uid: 'phoneNumber', sortable: true },
      { name: 'WORK TIME', uid: 'workTime', sortable: true },
      { name: 'UPDATE BY', uid: 'updatedBy', sortable: true },
      { name: 'UPDATE DATE', uid: 'updatedAt', sortable: true },
      // { name: 'REMARK', uid: 'dayIs', sortable: true }
      { name: 'ACTIONS', uid: 'actions' }
    ],
    initialVisibleColumns: [
      'id',
      'internalId',
      'department',
      'position',
      'manager',
      // 'secondManager',
      // 'phoneNumber',
      'workTime',
      'updatedBy',
      'updatedAt',
      // 'remark',
      'actions'
    ],
    statusOptions: [
      { name: 'Software Engineer II', uid: 'Software Engineer II' },
      { name: 'Software Engineer I', uid: 'Software Engineer I' },
      { name: 'Senior Software Engineer I', uid: 'Senior Software Engineer I' },
      { name: 'UI/UX Designer I', uid: 'UI/UX Designer I' }
    ]
  },
  devicems: {
    columns: [
      { name: 'NAME', uid: 'userName', sortable: true },
      { name: 'ID CARD', uid: 'internalId', sortable: true },
      { name: 'DEVICE', uid: 'device', sortable: false },
      { name: 'LAST ACCESS', uid: 'createdAt', sortable: true },
      { name: 'STATUS', uid: 'status', sortable: true },
      { name: 'ACTIONS', uid: 'actions' }
    ],
    initialVisibleColumns: [
      'userName',
      'internalId',
      'device',
      'createdAt',
      'status',
      'actions'
    ],
    statusOptions: [
      { name: 'All', uid: 'All' },
      { name: 'Active', uid: 'ACTIVE' },
      { name: 'Inactive', uid: 'INACTIVE' },
      { name: 'Pending', uid: 'PENDING' }
    ]
  }
};

export const statusColorMapMock = {
  accept: 'success',
  request: 'warning',
  present: 'success',
  absent: 'danger',
  missedCheckOut: 'danger',
  missedCheckIn: 'warning',
  approved: 'success',
  rejected: 'danger',
  earlyCheckOut: 'warning',
  // New status values
  REQUEST: 'default',
  PENDING: 'warning',
  ACCEPTED: 'success',
  REJECTED: 'danger'
};

// Mock data generator
const generateRandomTime = (startHour: number, endHour: number): string => {
  const hour =
    Math.floor(Math.random() * (endHour - startHour + 1)) + startHour;
  const minute = Math.floor(Math.random() * 60);
  const second = Math.floor(Math.random() * 60);
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12; // Convert to 12-hour format

  return `${hour12.toString().padStart(2, '0')}:${minute
    .toString()
    .padStart(2, '0')}:${second.toString().padStart(2, '0')} ${ampm}`;
};

// Updated Mock data generator
const generateRandomUser = (id: number) => {
  return {
    id: id,
    name: `User ${id}`,
    email: `user${id}@example.com`,
    avatar: `https://i.pinimg.com/564x/84/16/d7/8416d76f65c4557628631c93eb35cd53.jpg`
  };
};

// Updated Mock data generator
const generateMockData = (type: string, count: number) => {
  return Array.from({ length: count }, (_, index) => {
    const id = index + 1;
    const baseData = {
      uid: '11',
      id: id,
      date: `${String(id).padStart(2, '0')}/08/2024`,
      status:
        listConfigs[type].statusOptions[
          Math.floor(Math.random() * listConfigs[type].statusOptions.length)
        ].uid
    };
    if (type === 'attendance') {
      return {
        ...baseData,
        checkIn: generateRandomTime(7, 10),
        checkOut: generateRandomTime(16, 19),
        type: 'Regular'
      };
    } else if (type === 'leavems' || type === 'otms') {
      return {
        ...baseData,
        id: generateRandomUser(id),
        department: `Department ${id}`,
        duration: `${Math.floor(Math.random() * 8) + 1} hours`,
        reason: `Reason ${id}`,
        type: ['Annual Leave', 'Sick Leave', 'Special Leave'][
          Math.floor(Math.random() * 3)
        ],
        actions: 'View'
      };
    } else if (type === 'ums') {
      return {
        ...baseData,
        id: generateRandomUser(id),
        workshift: `WorkShift ${id}`,
        position: `Position ${id}`,
        department: `Department ${id}`,
        actions: 'View'
      };
    } else if (type === 'attms') {
      return {
        ...baseData,
        id: generateRandomUser(id),
        department: `Department ${id}`,
        checkIn: generateRandomTime(7, 10),
        checkOut: generateRandomTime(16, 19),
        type: 'Regular'
      };
    } else {
      return {
        ...baseData,
        duration: `${Math.floor(Math.random() * 8) + 1} hours`,
        reason: `Reason ${id}`,
        ...(type === 'leave' && {
          type: ['Annual Leave', 'Sick Leave', 'Special Leave'][
            Math.floor(Math.random() * 3)
          ]
        }),
        actions: 'View'
      };
    }
  });
};

export const getMockDataByUid = (uid: string, type: string) => {
  const userId = Math.floor(Math.random() * 20) + 1;
  const baseData = {
    uid: uid,
    id: {
      id: userId,
      name: `User ${userId}`,
      email: `user${userId}@example.com`,
      avatar: `https://i.pinimg.com/564x/84/16/d7/8416d76f65c4557628631c93eb35cd53.jpg`
    },
    date: `${String(Math.floor(Math.random() * 28) + 1).padStart(
      2,
      '0'
    )}/08/2023`,
    status:
      listConfigs[type].statusOptions[
        Math.floor(Math.random() * listConfigs[type].statusOptions.length)
      ].uid
  };

  switch (type) {
    case 'attms':
      return {
        ...baseData,
        department: `Department ${userId}`,
        checkIn: generateRandomTime(7, 10),
        checkOut: generateRandomTime(16, 19),
        type: 'Regular',
        actions: 'View'
      };
    case 'leavems':
      return {
        ...baseData,
        department: `Department ${userId}`,
        duration: `${Math.floor(Math.random() * 8) + 1} hours`,
        reason: `Reason for leave`,
        type: ['Annual Leave', 'Sick Leave', 'Special Leave'][
          Math.floor(Math.random() * 3)
        ],
        actions: 'View'
      };
    case 'otms':
      return {
        ...baseData,
        department: `Department ${userId}`,
        duration: `${Math.floor(Math.random() * 8) + 1} hours`,
        reason: `Reason for overtime`,
        actions: 'View'
      };
    default:
      throw new Error(`Unsupported type: ${type}`);
  }
};

export const mockData: any = {
  leave: generateMockData('leave', 20),
  attendance: generateMockData('attendance', 20),
  overtime: generateMockData('overtime', 20),
  leavems: generateMockData('leavems', 20),
  ums: generateMockData('ums', 20),
  otms: generateMockData('otms', 20),
  attms: generateMockData('attms', 20)
};

// Add helper text for attms table
export const attmsHelperText =
  'Columns "Total Late In (Selected Range)" and "Total Late Time (Selected Range)" show the number of late days and total late minutes for the selected date and late range.';
