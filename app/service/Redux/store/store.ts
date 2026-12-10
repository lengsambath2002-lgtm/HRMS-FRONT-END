import { configureStore } from '@reduxjs/toolkit';
import userDataSlice from '../userDataSlice';
import listUserManagementSlice from '../listUserManagementSlice';

export const store = configureStore({
  reducer: {
    usersLMS: userDataSlice,
    listUserManagement: listUserManagementSlice // Add new slice here
  }
});

export type RootState = ReturnType<typeof store.getState>;
