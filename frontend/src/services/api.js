import { handleLocalRequest } from './localDb';

const api = {
  get: (url, config = {}) => handleLocalRequest('GET', url, {}, config.params || {}),
  post: (url, data = {}, config = {}) => handleLocalRequest('POST', url, data, config.params || {}),
  put: (url, data = {}, config = {}) => handleLocalRequest('PUT', url, data, config.params || {}),
  patch: (url, data = {}, config = {}) => handleLocalRequest('PATCH', url, data, config.params || {}),
  delete: (url, config = {}) => handleLocalRequest('DELETE', url, {}, config.params || {}),
};

export default api;
