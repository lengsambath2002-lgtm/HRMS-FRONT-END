// Column setup for the Accounts table (features/summary/components/details/client.tsx).
// Labels are translated through lib/i18n/tableKm.ts.
export const listConfigs: any = {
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
  }
};
