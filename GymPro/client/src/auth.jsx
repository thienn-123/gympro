import React,{createContext,useContext,useEffect,useState}from'react';import api from'./api';
const C=createContext(null);export const useAuth=()=>useContext(C);
export function AuthProvider({children}){const[user,setUser]=useState(null),[loading,setLoading]=useState(true);
useEffect(()=>{if(sessionStorage.getItem('gympro_token'))api.get('/auth/me').then(r=>setUser(r.data.user)).catch(()=>sessionStorage.removeItem('gympro_token')).finally(()=>setLoading(false));else setLoading(false)},[]);
const login=async(email,password)=>{const r=await api.post('/auth/login',{email,password});sessionStorage.setItem('gympro_token',r.data.token);setUser(r.data.user);return r.data};
const register=async(data)=>{const r=await api.post('/auth/register',data);sessionStorage.setItem('gympro_token',r.data.token);setUser(r.data.user)};
const logout=()=>{sessionStorage.removeItem('gympro_token');setUser(null)};
return <C.Provider value={{user,loading,login,register,logout,setUser}}>{children}</C.Provider>}
