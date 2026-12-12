import axios from 'axios';
const api=axios.create({baseURL:import.meta.env.VITE_API_URL||(import.meta.env.DEV?'http://localhost:5000/api':'https://gympro-production-be49ed23.up.railway.app/api')});
api.interceptors.request.use(c=>{const t=sessionStorage.getItem('gympro_token');if(t)c.headers.Authorization=`Bearer ${t}`;return c});
export default api;
