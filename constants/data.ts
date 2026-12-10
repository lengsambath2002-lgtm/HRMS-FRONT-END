export type User = {
  id: number;
  name: string;
  company: string;
  role: string;
  verified: boolean;
  status: string;
};

export const users: User[] = [
  {
    id: 1,
    name: 'EK Sarayuth',
    company: 'Kosign',
    role: 'Frontend Developer',
    verified: false,
    status: 'Active'
  }
];

export type Employee = {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  gender: string;
  date_of_birth: string; // Consider using a proper date type if possible
  street: string;
  city: string;
  state: string;
  country: string;
  zipcode: string;
  longitude?: number; // Optional field
  latitude?: number; // Optional field
  job: string;
  profile_picture?: string | null; // Profile picture can be a string (URL) or null (if no picture)
};

export const navItems: any[] = [
  // Navigation items
  {
    title: 'Summary',
    href: '/',
    label: 'summary'
  },
  {
    title: 'Attendance',
    href: '/summary/attendance',
    label: 'attendance'
  },
  {
    title: 'Leave',
    href: '/summary/leave',
    label: 'leave'
  },
  {
    title: 'Annual Leave Management',
    href: '/admin/sdw',
    label: 'sdw'
  },
  {
    title: 'Overtime',
    href: '/summary/overtime',
    label: 'overtime'
  },
  {
    title: 'Calendar Department',
    href: '/summary/calendardep',
    label: 'calendardep'
  },
  {
    title: 'Manage Leave',
    href: '/admin/leavems',
    label: 'leavems'
  },
  {
    title: 'Manage Overtime',
    href: '/admin/otms',
    label: 'otms'
  },
  {
    title: 'Manage Attendance',
    href: '/admin/attms',
    label: 'attms'
  },
  {
    title: 'Employee Management',
    href: '/admin/employees',
    label: 'employees'
  },
  {
    title: 'Organization',
    href: '/admin/organization',
    label: 'organization'
  },
  {
    title: 'Roles & Permissions',
    href: '/admin/roles',
    label: 'roles'
  },
  {
    title: 'Companies',
    href: '/platform/companies',
    label: 'companies'
  },
  {
    title: 'Manage Device',
    href: '/admin/devicems',
    label: 'devicems'
  },
  {
    title: 'Leave Balance',
    href: '/admin/leavebalances',
    label: 'leavebalances'
  },
  {
    title: 'Settings',
    href: '/admin/snp',
    label: 'snp'
  },

  {
    title: 'Auto - Schedule',
    href: '/admin/schedule',
    label: 'schedule'
  },

  {
    title: 'Weekly WorkShift',
    href: '/admin/schedule',
    label: 'schedule'
  },

  {
    title: 'AI Assistance',
    href: '/admin/schedule',
    label: 'schedule'
  },
  {
    title: 'Calendar',
    href: '/calendar',
    label: 'calendar'
  },
  {
    title: 'Check in',
    href: '/checkin',
    label: 'checkin'
  },
  {
    title: 'Policies',
    href: '/policies',
    label: 'policies'
  },
  {
    title: 'Leave Operations',
    href: '/admin/leave-ops',
    label: 'leaveops'
  },
  {
    title: 'Overtime Operations',
    href: '/admin/overtime-ops',
    label: 'overtimeops'
  },
  {
    title: 'Attendance Operations',
    href: '/admin/attendance-ops',
    label: 'attendanceops'
  }
];
