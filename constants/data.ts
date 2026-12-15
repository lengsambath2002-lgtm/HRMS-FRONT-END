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
    title: 'Overtime',
    href: '/summary/overtime',
    label: 'overtime'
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
    title: 'Profile changes',
    href: '/admin/profile-changes',
    label: 'profilechanges'
  },
  {
    title: 'Organization',
    href: '/admin/organization',
    label: 'organization'
  },
  {
    title: 'Companies',
    href: '/platform/companies',
    label: 'companies'
  },
  {
    title: 'Settings',
    href: '/admin/snp',
    label: 'snp'
  },
  {
    title: 'Calendar',
    href: '/calendar',
    label: 'calendar'
  },
  {
    title: 'Board',
    href: '/board',
    label: 'board'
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
  }
];
