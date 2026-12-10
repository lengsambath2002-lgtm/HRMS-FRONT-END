import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  session: {
    clph_NO: '',
    dvsn_CD: '',
    dvsn_NM: '',
    eml: '',
    flnm: '',
    id: '',
    jbcl_NM: '',
    prfl_PHTG: '',
    token: '',
    use_intt_id: '',
    userId: ''
  },
  isLogInLMS: '', // Add new state property
  userRole: [] as string[] // New property for user role - properly typed as array
};

const dataSlice = createSlice({
  name: 'lms',
  initialState,
  reducers: {
    get_session(state, action) {
      state.session = action.payload;
    },

    // New action to set LMS login status
    checkIfLoginWithLMS(state, action) {
      state.isLogInLMS = action.payload;
    },

    // Reset the session to initial state
    clear_session(state) {
      state.session = initialState.session;
    },

    // Reducer to set user role
    get_userRole(state, action) {
      state.userRole = action.payload;
    },

    // Reducer to clear user role
    clear_userRole(state) {
      state.userRole = [];
    }
  }
});

// Export action and reducer
export const {
  get_session,
  checkIfLoginWithLMS,
  clear_session,
  get_userRole,
  clear_userRole
} = dataSlice.actions;

export default dataSlice.reducer;
