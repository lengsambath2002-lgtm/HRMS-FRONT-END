export const workHoursOptions = [
  {
    label: 'Full Time',
    options: [
      { value: 'ft-standard', label: '8:00 AM - 5:00 PM' },
      { value: 'ft-early', label: '7:00 AM - 4:00 PM' },
      { value: 'ft-late', label: '9:00 AM - 6:00 PM' },
      { value: 'ft-flex', label: 'Flexible 8 hours' }
    ]
  },
  {
    label: 'Part Time',
    options: [
      { value: 'pt-morning', label: '8:00 AM - 12:00 PM' },
      { value: 'pt-afternoon', label: '1:00 PM - 5:00 PM' },
      { value: 'pt-evening', label: '5:00 PM - 9:00 PM' },
      { value: 'pt-weekend', label: 'Saturday & Sunday, 9:00 AM - 5:00 PM' }
    ]
  },
  {
    label: 'Shift Work',
    options: [
      { value: 'shift-day', label: 'Day Shift: 6:00 AM - 2:00 PM' },
      { value: 'shift-evening', label: 'Evening Shift: 2:00 PM - 10:00 PM' },
      { value: 'shift-night', label: 'Night Shift: 10:00 PM - 6:00 AM' },
      { value: 'shift-rotating', label: 'Rotating Shifts' }
    ]
  }
];
