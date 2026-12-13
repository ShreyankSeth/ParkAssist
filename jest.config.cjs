module.exports = {
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  moduleNameMapper: {
    '\\.(css|less|scss|sass)$': 'identity-obj-proxy',
    '\\.(jpg|jpeg|png|gif|svg|webp)$': '<rootDir>/src/__mocks__/fileMock.js',
    '(^|/)env(\\.js)?$': '<rootDir>/src/__mocks__/envMock.js'
  },
  transform: {
    '^.+\\.(js|jsx)$': 'babel-jest'
  },
  collectCoverageFrom: [
    'src/components/UserDashboard.jsx',
    'src/components/BookMyShowSlotGrid.jsx',
    'src/components/PaymentModal.jsx',
    'src/hooks/useDebounce.js',
    'src/utils/apiClient.js',
    'src/store/useParkingStore.js'
  ]
};
