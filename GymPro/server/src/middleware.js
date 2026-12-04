import jwt from 'jsonwebtoken';
import { User } from './models.js';

export async function protect(req,res,next){
  try{
    const token=req.headers.authorization?.startsWith('Bearer ')?req.headers.authorization.split(' ')[1]:null;
    if(!token) return res.status(401).json({message:'Vui lòng đăng nhập'});
    const decoded=jwt.verify(token,process.env.JWT_SECRET);
    req.user=await User.findById(decoded.id).select('-password');
    if(!req.user) return res.status(401).json({message:'Tài khoản không tồn tại'});
    if(req.user.role==='trainer'&&!req.user.approved)return res.status(403).json({message:'Trainer account is suspended'});
    next();
  }catch(e){return res.status(401).json({message:'Token không hợp lệ hoặc đã hết hạn'});}
}
export const allow=(...roles)=>(req,res,next)=>roles.includes(req.user?.role)?next():res.status(403).json({message:'Bạn không có quyền thực hiện chức năng này'});
export const asyncHandler=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
