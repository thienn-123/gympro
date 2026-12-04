import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {User,Package,Subscription,Appointment,TrainerSchedule,LeaveRequest,WorkoutPlan,Payment,Attendance,TrainerAttendance,Notification,Message,Review,Promotion} from './models.js';
import {protect,allow,asyncHandler} from './middleware.js';
import {repairTextEncoding} from './repairTextEncoding.js';

dotenv.config();
const app=express();
app.use(cors({origin:process.env.CLIENT_URL?.split(',')||true}));
app.use(express.json({limit:'2mb'})); app.use(morgan('dev'));
const wrap=asyncHandler;
const notify=async(user,title,message)=>Notification.create({user,title:repairTextEncoding(title),message:repairTextEncoding(message)});
const sign=user=>jwt.sign({id:user._id,role:user.role},process.env.JWT_SECRET,{expiresIn:'7d'});
const safeUser=u=>({_id:u._id,name:u.name,email:u.email,role:u.role,phone:u.phone,avatar:u.avatar,bio:u.bio,specialty:u.specialty,experience:u.experience,certificates:u.certificates,height:u.height,weight:u.weight,goal:u.goal,approved:u.approved});
const isSelectableGymPackage=pack=>pack?.type==='gym'&&[1,30,90,180,365].includes(Number(pack.durationDays));
const isSelectablePackage=pack=>pack?.type==='pt'||isSelectableGymPackage(pack);

app.get('/api/health',(req,res)=>res.json({status:'ok',app:'GymPro API'}));
app.get('/api/payment-config',(req,res)=>res.json({bankId:process.env.VIETQR_BANK_ID||'',bankName:process.env.VIETQR_BANK_NAME||'',accountNo:process.env.VIETQR_ACCOUNT_NO||'',accountName:process.env.VIETQR_ACCOUNT_NAME||'',configured:Boolean(process.env.VIETQR_BANK_ID&&process.env.VIETQR_ACCOUNT_NO&&process.env.VIETQR_ACCOUNT_NAME)}));

app.post('/api/auth/register',wrap(async(req,res)=>{
 const {name,email,password,phone}=req.body;
 if(!name||!email||!password||password.length<6) return res.status(400).json({message:'Vui lÃ²ng nháº­p Ä‘á»§ thÃ´ng tin; máº­t kháº©u tá»‘i thiá»ƒu 6 kÃ½ tá»±'});
 if(await User.findOne({email})) return res.status(409).json({message:'Email Ä‘Ã£ Ä‘Æ°á»£c sá»­ dá»¥ng'});
 const user=await User.create({name,email,password:await bcrypt.hash(password,10),phone,role:'member'});
 res.status(201).json({token:sign(user),user:safeUser(user)});
}));
app.post('/api/auth/login',wrap(async(req,res)=>{
 const user=await User.findOne({email:req.body.email});
 if(!user||!await bcrypt.compare(req.body.password||'',user.password)) return res.status(401).json({message:'Email hoáº·c máº­t kháº©u khÃ´ng Ä‘Ãºng'});
 if(user.role==='trainer'&&!user.approved) return res.status(403).json({message:'TÃ i khoáº£n PT Ä‘ang chá» duyá»‡t'});
 res.json({token:sign(user),user:safeUser(user)});
}));
app.get('/api/auth/me',protect,(req,res)=>res.json({user:req.user}));
app.patch('/api/auth/profile',protect,wrap(async(req,res)=>{
 const fields=['name','phone','avatar','bio','specialty','experience','height','weight','goal'];
 fields.forEach(k=>{if(req.body[k]!==undefined)req.user[k]=req.body[k]});
 await req.user.save();res.json({user:safeUser(req.user)});
}));
app.patch('/api/auth/password',protect,wrap(async(req,res)=>{
 const {currentPassword,newPassword}=req.body;
 if(!await bcrypt.compare(currentPassword,req.user.password))return res.status(400).json({message:'Máº­t kháº©u hiá»‡n táº¡i khÃ´ng Ä‘Ãºng'});
 if(!newPassword||newPassword.length<6)return res.status(400).json({message:'Máº­t kháº©u má»›i tá»‘i thiá»ƒu 6 kÃ½ tá»±'});
 req.user.password=await bcrypt.hash(newPassword,10);await req.user.save();res.json({message:'Äá»•i máº­t kháº©u thÃ nh cÃ´ng'});
}));

app.get('/api/packages',wrap(async(req,res)=>{
 const q=req.query.all==='true'?{}:{active:true};
 const packages=await Package.find(q).sort({price:1});
 if(req.query.all==='true')return res.json(packages);
 const seen=new Set();
 res.json(packages.filter(p=>isSelectablePackage(p)).filter(p=>{const key=`${p.type}:${String(p.name||'').trim().toLocaleLowerCase()}:${p.sessions||0}`;if(seen.has(key))return false;seen.add(key);return true;}));
}));
app.post('/api/packages',protect,allow('admin'),wrap(async(req,res)=>res.status(201).json(await Package.create(req.body))));
app.patch('/api/packages/:id',protect,allow('admin'),wrap(async(req,res)=>res.json(await Package.findByIdAndUpdate(req.params.id,req.body,{new:true,runValidators:true}))));
app.delete('/api/packages/:id',protect,allow('admin'),wrap(async(req,res)=>{await Package.findByIdAndUpdate(req.params.id,{active:false});res.json({message:'ÄÃ£ áº©n gÃ³i táº­p'});}));
app.delete('/api/packages/:id/permanent',protect,allow('admin'),wrap(async(req,res)=>{const pack=await Package.findById(req.params.id);if(!pack)return res.status(404).json({message:'Package not found'});if(await Subscription.exists({package:pack._id}))return res.status(409).json({message:'This package has subscriptions and cannot be deleted. Hide it instead.'});await pack.deleteOne();res.json({message:'Package deleted'});}));

app.get('/api/trainers',wrap(async(req,res)=>{
 const q={role:'trainer',approved:true};const list=await User.find(q).select('-password');
 const ids=list.map(x=>x._id);const reviews=await Review.aggregate([{$match:{trainer:{$in:ids}}},{$group:{_id:'$trainer',rating:{$avg:'$rating'},count:{$sum:1}}}]);
 res.json(list.map(t=>({...safeUser(t),review:reviews.find(r=>String(r._id)===String(t._id))||{rating:0,count:0}})));
}));
app.get('/api/users',protect,allow('admin'),wrap(async(req,res)=>{
 const q=req.query.role?{role:req.query.role}:{};
 res.json((await User.find(q).select('-password').sort({createdAt:-1})).map(safeUser));
}));
app.post('/api/users',protect,allow('admin'),wrap(async(req,res)=>{
 const {name,email,password,role,...rest}=req.body;
 if(await User.findOne({email}))return res.status(409).json({message:'Email Ä‘Ã£ tá»“n táº¡i'});
 const u=await User.create({name,email,password:await bcrypt.hash(password||'Admin123!',10),role:role||'member',...rest});
 res.status(201).json(safeUser(u));
}));
app.patch('/api/users/:id',protect,allow('admin'),wrap(async(req,res)=>{
 const allowed=['name','phone','role','approved','specialty','experience','bio'];
 const data={};allowed.forEach(k=>{if(req.body[k]!==undefined)data[k]=req.body[k]});
 res.json(safeUser(await User.findByIdAndUpdate(req.params.id,data,{new:true}).select('-password')));
}));
app.delete('/api/users/:id',protect,allow('admin'),wrap(async(req,res)=>{
 if(String(req.user._id)===req.params.id)return res.status(400).json({message:'KhÃ´ng thá»ƒ tá»± xÃ³a tÃ i khoáº£n Ä‘ang Ä‘Äƒng nháº­p'});
 await User.findByIdAndDelete(req.params.id);res.json({message:'ÄÃ£ xÃ³a tÃ i khoáº£n'});
}));

app.post('/api/subscriptions',protect,allow('member'),wrap(async(req,res)=>{
 if(req.body.method==='bank_transfer'&&!(process.env.VIETQR_BANK_ID&&process.env.VIETQR_ACCOUNT_NO&&process.env.VIETQR_ACCOUNT_NAME))return res.status(503).json({message:'Thanh toÃ¡n online chÆ°a Ä‘Æ°á»£c cáº¥u hÃ¬nh tÃ i khoáº£n ngÃ¢n hÃ ng. Vui lÃ²ng chá»n tiá»n máº·t hoáº·c liÃªn há»‡ phÃ²ng táº­p.'});
 const pack=await Package.findById(req.body.packageId);
 if(!pack||!pack.active||!isSelectablePackage(pack))return res.status(404).json({message:'KhÃ´ng tÃ¬m tháº¥y gÃ³i táº­p'});
 let trainer=null,trainingGoal;
 if(pack.type==='pt'||req.body.trainerId){
   trainer=await User.findOne({_id:req.body.trainerId,role:'trainer',approved:true});
   if(!trainer&&pack.type==='pt')return res.status(400).json({message:'Vui lòng chọn PT hợp lệ'});
   if(req.body.trainerId&&!trainer)return res.status(400).json({message:'PT không hợp lệ'});
   if(trainer){
     trainingGoal=req.body.trainingGoal;
     if(!['muscle_gain','fat_loss','health'].includes(trainingGoal))return res.status(400).json({message:'Vui lòng chọn mục tiêu tập luyện'});
   }
 }
 const now=new Date();
 const equivalentPackageIds=await Package.distinct("_id",{type:pack.type,name:pack.name,sessions:pack.sessions});
 const duplicate=await Subscription.exists({member:req.user._id,package:{$in:equivalentPackageIds},trainer:trainer?._id||null,$or:[{status:{$in:['pending_payment','pending_trainer']}},{status:'active',endDate:{$gt:now},...(pack.type==='pt'?{remainingSessions:{$gt:0}}:{})}]});
 if(duplicate)return res.status(409).json({message:'Bạn đã có gói này đang chờ xử lý hoặc còn hiệu lực với PT đã chọn.'});
 let promotion=null,discountAmount=0;
 if(req.body.promotionCode){
   promotion=await Promotion.findOne({code:String(req.body.promotionCode).trim().toUpperCase(),active:true});
   const now=new Date();
   if(!promotion||(promotion.startAt&&promotion.startAt>now)||(promotion.endAt&&promotion.endAt<now)||(promotion.usageLimit&&promotion.usedCount>=promotion.usageLimit))return res.status(400).json({message:'MÃ£ khuyáº¿n mÃ£i khÃ´ng há»£p lá»‡, Ä‘Ã£ háº¿t háº¡n hoáº·c háº¿t lÆ°á»£t'});
   discountAmount=promotion.discountType==='percent'?Math.round(pack.price*Math.min(promotion.discountValue,100)/100):Math.min(pack.price,promotion.discountValue);
 }
 const startDate=now,endDate=new Date(now.getTime()+(pack.durationDays||30)*86400000);
 const sub=await Subscription.create({member:req.user._id,trainer:trainer?._id||null,package:pack._id,type:pack.type,trainingGoal,startDate,endDate,totalSessions:pack.sessions,remainingSessions:pack.sessions,status:'pending_payment',promotionCode:promotion?.code,discountAmount});
 const payment=await Payment.create({member:req.user._id,subscription:sub._id,amount:pack.price-discountAmount,method:req.body.method||'cash'});
 if(promotion){promotion.usedCount+=1;await promotion.save();}
 await notify(req.user._id,'ÄÄƒng kÃ½ Ä‘Ã£ Ä‘Æ°á»£c ghi nháº­n',`YÃªu cáº§u ${pack.name} Ä‘ang chá» thanh toÃ¡n.`);
 res.status(201).json({subscription:sub,payment,transferCode:`GYMPRO${String(payment._id).slice(-8).toUpperCase()}`});
}));
app.get('/api/subscriptions',protect,wrap(async(req,res)=>{
 await Subscription.updateMany({status:{$in:['active','pending_trainer']},endDate:{$lte:new Date()}},{$set:{status:'expired'}});
 const q=req.user.role==='admin'?{}:req.user.role==='trainer'?{trainer:req.user._id}:{member:req.user._id};
 res.json(await Subscription.find(q).populate('member','name email').populate('trainer','name specialty').populate('package').sort({createdAt:-1}));
}));
app.patch('/api/subscriptions/:id/status',protect,allow('admin'),wrap(async(req,res)=>{
 const sub=await Subscription.findById(req.params.id).populate('package');
 if(!sub)return res.status(404).json({message:'KhÃ´ng tÃ¬m tháº¥y Ä‘Äƒng kÃ½'});
 const {status,trainerId}=req.body;
 if(status==='rejected'){
   if(!['pending_payment','pending_trainer'].includes(sub.status))return res.status(400).json({message:'Chá»‰ cÃ³ thá»ƒ tá»« chá»‘i yÃªu cáº§u chÆ°a hoÃ n táº¥t'});
   sub.status='rejected';
   await Payment.updateOne({subscription:sub._id,status:{$in:['pending','awaiting_confirmation','paid']}},{$set:{status:'refunded'}});
   if(sub.promotionCode)await Promotion.updateOne({code:sub.promotionCode,usedCount:{$gt:0}},{$inc:{usedCount:-1}});
 }
 else if(status!=='active')return res.status(400).json({message:'Tráº¡ng thÃ¡i Ä‘Äƒng kÃ½ khÃ´ng há»£p lá»‡'});
 else return res.status(400).json({message:'HÃ£y xÃ¡c nháº­n thanh toÃ¡n táº¡i má»¥c Thanh toÃ¡n'});
 await sub.save();await notify(sub.member,'Cáº­p nháº­t gÃ³i táº­p',`Tráº¡ng thÃ¡i Ä‘Äƒng kÃ½: ${sub.status}`);
 res.json(sub);
}));
app.patch('/api/subscriptions/:id/accept-trainer',protect,allow('trainer'),wrap(async(req,res)=>{
 const sub=await Subscription.findOne({_id:req.params.id,trainer:req.user._id,type:'pt'});
 if(!sub)return res.status(404).json({message:'KhÃ´ng tÃ¬m tháº¥y yÃªu cáº§u'});
 if(sub.status!=='pending_trainer')return res.status(400).json({message:'GÃ³i nÃ y khÃ´ng chá» PT xÃ¡c nháº­n'});
 sub.status='active';await sub.save();
 await notify(sub.member,'PT Ä‘Ã£ tiáº¿p nháº­n','PT Ä‘Ã£ xÃ¡c nháº­n tiáº¿p nháº­n gÃ³i huáº¥n luyá»‡n cá»§a báº¡n.');res.json(sub);
}));

app.post('/api/schedules',protect,allow('trainer'),wrap(async(req,res)=>{
 const {startAt,endAt}=req.body;const start=new Date(startAt),end=new Date(endAt);
 if(!(start<end)||start<new Date())return res.status(400).json({message:'Khung giá» khÃ´ng há»£p lá»‡'});
 const clash=await TrainerSchedule.findOne({trainer:req.user._id,startAt:{$lt:end},endAt:{$gt:start}});
 if(clash)return res.status(409).json({message:'Khung giá» bá»‹ trÃ¹ng'});
 res.status(201).json(await TrainerSchedule.create({trainer:req.user._id,startAt:start,endAt:end}));
}));
app.get('/api/schedules',protect,wrap(async(req,res)=>{
 if(req.user.role==='member'){
  const trainers=await User.find({role:'trainer',approved:true}).select('name specialty');
  const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'});
  const now=new Date(),firstDay=formatter.format(now);let cursor=new Date(`${firstDay}T00:00:00+07:00`);
  const lastDay=new Date(cursor);lastDay.setUTCDate(lastDay.getUTCDate()+30);
  const trainerIds=trainers.map(t=>t._id);
  const appointments=await Appointment.find({trainer:{$in:trainerIds},status:{$in:['pending','confirmed']},startAt:{$lt:lastDay},endAt:{$gt:now}}).select('trainer startAt endAt');
  const availability=await TrainerSchedule.find({trainer:{$in:trainerIds},isBookingSlot:{$ne:true},available:true,startAt:{$lt:lastDay},endAt:{$gt:now}}).select('trainer startAt endAt');
  const slots=[];
  for(let day=0;day<30;day++){
   const date=formatter.format(cursor);
   for(let hour=6;hour<22;hour++){
    const start=new Date(`${date}T${String(hour).padStart(2,'0')}:00:00+07:00`),end=new Date(start.getTime()+60*60*1000);
    if(start<=now)continue;
    for(const trainer of trainers){
     const isOpen=availability.some(window=>String(window.trainer)===String(trainer._id)&&window.startAt<=start&&window.endAt>=end);
     if(!isOpen)continue;
     const overlaps=items=>items.some(item=>{const occupiedEnd=new Date(Math.min(item.endAt.getTime(),item.startAt.getTime()+3600000));return String(item.trainer)===String(trainer._id)&&item.startAt<end&&occupiedEnd>start;});
     const busy=overlaps(appointments);
     slots.push({_id:`slot-${trainer._id}-${start.getTime()}`,trainer,startAt:start,endAt:end,available:!busy,busy,canBook:!busy});
    }
   }
   cursor.setUTCDate(cursor.getUTCDate()+1);
  }
  return res.json(slots);
 }
 const q=req.user.role==='trainer'?{trainer:req.user._id,isBookingSlot:{$ne:true}}:req.query.trainer?{trainer:req.query.trainer,isBookingSlot:{$ne:true}}:{isBookingSlot:{$ne:true}};
 const list=await TrainerSchedule.find(q).populate('trainer','name specialty').sort({startAt:1});
 res.json(list);
}));
app.delete('/api/schedules/:id',protect,allow('trainer','admin'),wrap(async(req,res)=>{
 const q=req.user.role==='admin'?{_id:req.params.id}:{_id:req.params.id,trainer:req.user._id};
 const schedule=await TrainerSchedule.findOne(q);if(!schedule)return res.status(404).json({message:'KhÃ´ng tÃ¬m tháº¥y khung giá»'});
 if(await Appointment.exists({trainer:schedule.trainer,status:{$in:['pending','confirmed']},startAt:{$lt:schedule.endAt},endAt:{$gt:schedule.startAt}}))return res.status(409).json({message:'KhÃ´ng thá»ƒ xÃ³a khung giá» Ä‘ang cÃ³ lá»‹ch háº¹n'});
 await schedule.deleteOne();res.json({message:'ÄÃ£ xÃ³a khung giá»'});
}));

app.post('/api/leave-requests',protect,allow('trainer'),wrap(async(req,res)=>{
 const {startDate,endDate,reason}=req.body;
 const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'});
 if(!/^\d{4}-\d{2}-\d{2}$/.test(String(startDate||''))||!/^\d{4}-\d{2}-\d{2}$/.test(String(endDate||''))||!String(reason||'').trim())return res.status(400).json({message:'Vui lÃ²ng nháº­p ngÃ y nghá»‰ vÃ  lÃ½ do'});
 const start=new Date(`${startDate}T00:00:00+07:00`),end=new Date(`${endDate}T00:00:00+07:00`),today=formatter.format(new Date());
 if(formatter.format(start)!==startDate||formatter.format(end)!==endDate||startDate<today||end<start||String(reason).trim().length>500)return res.status(400).json({message:'NgÃ y nghá»‰ khÃ´ng há»£p lá»‡ hoáº·c lÃ½ do vÆ°á»£t quÃ¡ 500 kÃ½ tá»±'});
 const overlap=await LeaveRequest.exists({trainer:req.user._id,status:{$in:['pending','approved']},startDate:{$lte:end},endDate:{$gte:start}});
 if(overlap)return res.status(409).json({message:'ÄÃ£ cÃ³ Ä‘Æ¡n nghá»‰ trong khoáº£ng ngÃ y nÃ y'});
 const request=await LeaveRequest.create({trainer:req.user._id,startDate:start,endDate:end,reason:String(reason).trim()});
 const admins=await User.find({role:'admin'}).select('_id');
 await Promise.all(admins.map(admin=>notify(admin._id,'ÄÆ¡n xin nghá»‰ cá»§a PT',`${req.user.name} gá»­i Ä‘Æ¡n xin nghá»‰ tá»« ${startDate} Ä‘áº¿n ${endDate}.`)));
 res.status(201).json(request);
}));
app.get('/api/leave-requests',protect,allow('trainer','admin'),wrap(async(req,res)=>{
 const query=req.user.role==='admin'?{}:{trainer:req.user._id};
 res.json(await LeaveRequest.find(query).populate('trainer','name email').populate('reviewedBy','name').sort({createdAt:-1}));
}));
app.patch('/api/leave-requests/:id/status',protect,allow('admin'),wrap(async(req,res)=>{
 const request=await LeaveRequest.findById(req.params.id);
 if(!request)return res.status(404).json({message:'KhÃ´ng tÃ¬m tháº¥y Ä‘Æ¡n xin nghá»‰'});
 const {status}=req.body;
 if(!['approved','rejected'].includes(status)||request.status!=='pending')return res.status(400).json({message:'ÄÆ¡n nÃ y khÃ´ng cÃ²n chá» duyá»‡t'});
 if(status==='approved'){
  const endExclusive=new Date(request.endDate.getTime()+86400000);
  const appointment=await Appointment.exists({trainer:request.trainer,status:{$in:['pending','confirmed']},startAt:{$lt:endExclusive},endAt:{$gt:request.startDate}});
  if(appointment)return res.status(409).json({message:'PT cÃ³ lá»‹ch táº­p trong khoáº£ng ngÃ y xin nghá»‰. HÃ£y xá»­ lÃ½ lá»‹ch táº­p trÆ°á»›c khi duyá»‡t.'});
  await TrainerSchedule.deleteMany({trainer:request.trainer,startAt:{$lt:endExclusive},endAt:{$gt:request.startDate}});
 }
 request.status=status;request.reviewedBy=req.user._id;request.reviewedAt=new Date();await request.save();
 await notify(request.trainer,'Cáº­p nháº­t Ä‘Æ¡n xin nghá»‰',status==='approved'?'ÄÆ¡n xin nghá»‰ cá»§a báº¡n Ä‘Ã£ Ä‘Æ°á»£c duyá»‡t.':'ÄÆ¡n xin nghá»‰ cá»§a báº¡n Ä‘Ã£ bá»‹ tá»« chá»‘i.');
 res.json(request);
}));

app.post('/api/appointments',protect,allow('member'),wrap(async(req,res)=>{
 const {trainerId,subscriptionId,startAt,endAt,note}=req.body;
 const sub=await Subscription.findOne({_id:subscriptionId,member:req.user._id,type:'pt',status:'active',remainingSessions:{$gt:0},endDate:{$gt:new Date()}});
 if(!sub)return res.status(400).json({message:'Báº¡n cáº§n cÃ³ gÃ³i PT cÃ²n háº¡n vÃ  cÃ²n buá»•i'});
 if(String(sub.trainer)!==String(trainerId))return res.status(400).json({message:'PT khÃ´ng khá»›p vá»›i gÃ³i Ä‘Ã£ Ä‘Äƒng kÃ½'});
if(Array.isArray(req.body.dates)){
  const dates=[...new Set(req.body.dates.map(value=>String(value)))];
  if(!dates.length||dates.length>30||dates.some(value=>!/^\d{4}-\d{2}-\d{2}$/.test(value)))return res.status(400).json({message:'HÃ£y chá»n tá»« 1 Ä‘áº¿n 30 ngÃ y há»£p lá»‡'});
  const requested=[];
  const dateFormatter=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Ho_Chi_Minh",year:"numeric",month:"2-digit",day:"2-digit"});
  const today=dateFormatter.format(new Date());
  for(const value of dates){
   const start=new Date(`${value}T12:00:00+07:00`),end=new Date(start.getTime()+60*60*1000);
   if(!Number.isFinite(start.getTime())||dateFormatter.format(start)!==value||value<=today)return res.status(400).json({message:'NgÃ y táº­p pháº£i lÃ  ngÃ y trong tÆ°Æ¡ng lai'});
   requested.push({member:req.user._id,trainer:trainerId,subscription:sub._id,startAt:start,endAt:end,timePending:true,note});
  }
  const reservedCount=await Appointment.countDocuments({subscription:sub._id,status:{$in:['pending','confirmed']}});
  if(reservedCount+requested.length>sub.remainingSessions)return res.status(400).json({message:'Sá»‘ ngÃ y yÃªu cáº§u vÆ°á»£t quÃ¡ sá»‘ buá»•i cÃ²n láº¡i trong gÃ³i PT'});
  const created=await Appointment.insertMany(requested);
  await notify(trainerId,'CÃ³ yÃªu cáº§u Ä‘áº·t lá»‹ch má»›i',`${req.user.name} vá»«a gá»­i ${created.length} ngÃ y mong muá»‘n táº­p.`);
  return res.status(201).json(created);
 }
const start=new Date(startAt),end=new Date(endAt),now=new Date();
 const localHour=Number(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',hourCycle:'h23'}).format(start));
 if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||start<now||end.getTime()-start.getTime()!==3600000||start.getMinutes()!==0||start.getSeconds()!==0||start.getMilliseconds()!==0||localHour<6||localHour>=22)return res.status(400).json({message:'HÃ£y chá»n má»™t khung giá» má»™t tiáº¿ng tá»« 06:00 Ä‘áº¿n 22:00'});
const [trainerAppointments,memberAppointments]=await Promise.all([
  Appointment.find({trainer:trainerId,status:{$in:['pending','confirmed']},startAt:{$lt:end},endAt:{$gt:start}}).select('startAt endAt'),
  Appointment.find({member:req.user._id,status:{$in:['pending','confirmed']},startAt:{$lt:end},endAt:{$gt:start}}).select('startAt endAt')
 ]);
 const availability=await TrainerSchedule.exists({trainer:trainerId,isBookingSlot:{$ne:true},available:true,startAt:{$lte:start},endAt:{$gte:end}});
 if(!availability)return res.status(400).json({message:'Khung giá» nÃ y khÃ´ng náº±m trong lá»‹ch lÃ m viá»‡c PT. Vui lÃ²ng chá»n khung giá» Ä‘ang má»Ÿ.'});
 const overlapsRequestedSlot=ap=>{const occupiedEnd=new Date(Math.min(ap.endAt.getTime(),ap.startAt.getTime()+3600000));return ap.startAt<end&&occupiedEnd>start;};
 if(trainerAppointments.some(overlapsRequestedSlot))return res.status(409).json({message:'PT Ä‘Ã£ cÃ³ lá»‹ch trong khung giá» nÃ y'});
 if(memberAppointments.some(overlapsRequestedSlot))return res.status(409).json({message:'Báº¡n Ä‘Ã£ cÃ³ lá»‹ch khÃ¡c trong khung giá» nÃ y'});
 const slotKey=`${trainerId}:${start.getTime()}`;let reserved;
 const previousLock=await TrainerSchedule.findOne({bookingSlotKey:slotKey,available:false});
 if(previousLock){
  const lockAppointments=await Appointment.find({trainer:trainerId,status:{$in:['pending','confirmed']},startAt:{$lt:end},endAt:{$gt:start}}).select('startAt endAt');
  const occupyingAppointment=lockAppointments.some(overlapsRequestedSlot);
  const staleLock=!occupyingAppointment&&previousLock.updatedAt&&Date.now()-previousLock.updatedAt.getTime()>10000;
  if(staleLock)await TrainerSchedule.updateOne({_id:previousLock._id,available:false},{$set:{available:true}});
  else if(occupyingAppointment||!previousLock.createdAt||Date.now()-previousLock.createdAt.getTime()<=10000)return res.status(409).json({message:'Khung giá» nÃ y vá»«a Ä‘Æ°á»£c ngÆ°á»i khÃ¡c Ä‘áº·t'});
 }
 try{
  reserved=await TrainerSchedule.findOneAndUpdate({bookingSlotKey:slotKey,available:true},{$set:{available:false},$setOnInsert:{trainer:trainerId,startAt:start,endAt:end,isBookingSlot:true,bookingSlotKey:slotKey}},{new:true,upsert:true});
 }catch(error){if(error.code===11000)return res.status(409).json({message:'Khung giá» nÃ y vá»«a Ä‘Æ°á»£c ngÆ°á»i khÃ¡c Ä‘áº·t'});throw error;}
 let ap;
 try{ap=await Appointment.create({member:req.user._id,trainer:trainerId,subscription:sub._id,startAt:start,endAt:end,note});}
 catch(e){await TrainerSchedule.updateOne({_id:reserved._id},{$set:{available:true}});if(e.code===11000)return res.status(409).json({message:'Khung giá» nÃ y vá»«a Ä‘Æ°á»£c ngÆ°á»i khÃ¡c Ä‘áº·t'});throw e;}
 await notify(trainerId,'CÃ³ yÃªu cáº§u Ä‘áº·t lá»‹ch má»›i',`${req.user.name} vá»«a gá»­i yÃªu cáº§u Ä‘áº·t lá»‹ch.`);
 res.status(201).json(ap);
}));
app.get('/api/appointments',protect,wrap(async(req,res)=>{
 const q=req.user.role==='admin'?{}:req.user.role==='trainer'?{trainer:req.user._id}:{member:req.user._id};
 const appointments=await Appointment.find(q).populate('member','name email phone').populate('trainer','name specialty').populate('subscription').sort({startAt:1});
 const result=await Promise.all(appointments.map(async ap=>{
  const workoutDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(ap.startAt);
  const hasWorkoutPlan=Boolean(await WorkoutPlan.exists({member:ap.member._id,trainer:ap.trainer._id,workoutDate}));
  return {...ap.toObject(),hasWorkoutPlan};
 }));
 res.json(result);
}));
app.patch('/api/appointments/:id/status',protect,wrap(async(req,res)=>{
 const ap=await Appointment.findById(req.params.id);
 if(!ap)return res.status(404).json({message:'KhÃ´ng tÃ¬m tháº¥y lá»‹ch'});
 const isTrainer=req.user.role==='trainer'&&String(ap.trainer)===String(req.user._id);
 const isAdmin=req.user.role==='admin';
 const isMember=req.user.role==='member'&&String(ap.member)===String(req.user._id);
 if(!isTrainer&&!isAdmin&&!isMember)return res.status(403).json({message:'KhÃ´ng cÃ³ quyá»n'});
 const {status,trainerNote}=req.body;
 if(isMember)return res.status(403).json({message:'Lá»‹ch táº­p Ä‘Ã£ gá»­i khÃ´ng thá»ƒ chá»‰nh sá»­a hoáº·c há»§y. Vui lÃ²ng liÃªn há»‡ PT hoáº·c Admin.'});
 if(isTrainer&&!['confirmed','rejected','completed','no_show'].includes(status))return res.status(400).json({message:'Tráº¡ng thÃ¡i khÃ´ng há»£p lá»‡'});
 if(!['pending','confirmed','completed','cancelled','rejected','no_show'].includes(status))return res.status(400).json({message:'Tráº¡ng thÃ¡i khÃ´ng há»£p lá»‡'});
 if(status==='confirmed'&&ap.timePending){
  const start=new Date(req.body.startAt),end=new Date(start.getTime()+60*60*1000);
  if(!Number.isFinite(start.getTime()))return res.status(400).json({message:'Vui lÃ²ng nháº­p giá» há»£p lá»‡'});
  const localHour=Number(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',hourCycle:'h23'}).format(start));
  const requestedDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(ap.startAt);
  const chosenDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(start);
  if(start<=new Date()||requestedDay!==chosenDay||start.getMinutes()!==0||start.getSeconds()!==0||localHour<6||localHour>=22)return res.status(400).json({message:'HÃ£y chá»n giá» trong ngÃ y Ä‘Ã£ yÃªu cáº§u, tá»« 06:00 Ä‘áº¿n 21:00'});
  const [trainerClash,memberClash]=await Promise.all([
   Appointment.exists({_id:{$ne:ap._id},trainer:ap.trainer,status:{$in:['pending','confirmed']},timePending:{$ne:true},startAt:{$lt:end},endAt:{$gt:start}}),
   Appointment.exists({_id:{$ne:ap._id},member:ap.member,status:{$in:['pending','confirmed']},timePending:{$ne:true},startAt:{$lt:end},endAt:{$gt:start}})
  ]);
  if(trainerClash)return res.status(409).json({message:'PT Ä‘Ã£ cÃ³ lá»‹ch vÃ o giá» nÃ y. HÃ£y chá»n giá» khÃ¡c.'});
  if(memberClash)return res.status(409).json({message:'Há»™i viÃªn Ä‘Ã£ cÃ³ lá»‹ch khÃ¡c vÃ o giá» nÃ y. HÃ£y chá»n giá» khÃ¡c.'});
  ap.startAt=start;ap.endAt=end;ap.timePending=false;
 }
 if(status==='confirmed'&&(ap.status!=='pending'||ap.startAt<=new Date()))return res.status(400).json({message:'Only pending appointments that have not started can be confirmed'});
 if(status==='pending')return res.status(400).json({message:'Appointment status cannot be reset to pending'});
 if(status==='rejected'&&ap.status!=='pending')return res.status(400).json({message:'Only pending appointments can be rejected'});
 if(status==='no_show'&&(ap.status!=='confirmed'||ap.endAt>new Date()))return res.status(400).json({message:'A confirmed session can only be marked no-show after its end time'});
 if(status==='cancelled'&&!['pending','confirmed'].includes(ap.status))return res.status(400).json({message:'This appointment can no longer be cancelled'});
 if(status==='cancelled'&&ap.startAt<=new Date())return res.status(400).json({message:'An appointment cannot be cancelled after it has started'});
 if(status==='completed'&&(ap.status!=='confirmed'||ap.endAt>new Date()))return res.status(400).json({message:'A confirmed session can only be completed after its end time'});
 if(status==='completed'){
   if(!isTrainer&&!isAdmin)return res.status(403).json({message:'Chá»‰ PT hoáº·c Admin xÃ¡c nháº­n hoÃ n thÃ nh'});
   if(ap.sessionDeducted)return res.status(409).json({message:'Buá»•i táº­p Ä‘Ã£ Ä‘Æ°á»£c trá»« trÆ°á»›c Ä‘Ã³'});
   const sub=await Subscription.findOneAndUpdate({_id:ap.subscription,remainingSessions:{$gt:0}},{$inc:{remainingSessions:-1}},{new:true});
   if(!sub)return res.status(400).json({message:'GÃ³i PT khÃ´ng cÃ²n buá»•i'});
   const updated=await Appointment.findOneAndUpdate({_id:ap._id,status:'confirmed',sessionDeducted:false},{$set:{status:'completed',sessionDeducted:true,...(trainerNote!==undefined?{trainerNote}:{})}},{new:true});
   if(!updated){await Subscription.updateOne({_id:sub._id},{$inc:{remainingSessions:1}});return res.status(409).json({message:'Lá»‹ch Ä‘Ã£ Ä‘Æ°á»£c cáº­p nháº­t bá»Ÿi yÃªu cáº§u khÃ¡c'});}
   await notify(ap.member,'Lá»‹ch táº­p Ä‘Æ°á»£c cáº­p nháº­t','Lá»‹ch táº­p cá»§a báº¡n: completed');return res.json(updated);
 }
 ap.status=status;if(trainerNote!==undefined)ap.trainerNote=trainerNote;await ap.save();
if(['cancelled','rejected'].includes(status)){
  const schedules=await TrainerSchedule.find({trainer:ap.trainer,startAt:{$lte:ap.startAt},endAt:{$gte:ap.endAt}});
  for(const schedule of schedules){
   const stillBooked=await Appointment.exists({_id:{$ne:ap._id},trainer:ap.trainer,status:{$in:['pending','confirmed']},startAt:{$lt:schedule.endAt},endAt:{$gt:schedule.startAt}});
   if(!stillBooked)await TrainerSchedule.updateOne({_id:schedule._id},{$set:{available:true}});
  }
 }
 await notify(isMember?ap.trainer:ap.member,'Appointment updated','Appointment status: '+status);
 res.json(ap);
}));

app.post('/api/workouts',protect,allow('trainer'),wrap(async(req,res)=>{
 const {memberId,title,description,workoutDate,exercises}=req.body;
 if(!memberId||!title?.trim()||!workoutDate||!Array.isArray(exercises)||!exercises.length||exercises.some(e=>!String(e.name||'').trim()))return res.status(400).json({message:'Vui lÃ²ng nháº­p há»™i viÃªn, ngÃ y táº­p, tÃªn giÃ¡o Ã¡n vÃ  Ã­t nháº¥t má»™t bÃ i táº­p'});
 const assigned=await Subscription.findOne({member:memberId,trainer:req.user._id,status:'active'});
 if(!assigned)return res.status(403).json({message:'Há»™i viÃªn chÆ°a Ä‘Æ°á»£c phÃ¢n cÃ´ng cho báº¡n'});
 res.status(201).json(await WorkoutPlan.create({member:memberId,trainer:req.user._id,title:title.trim(),description,workoutDate,exercises:exercises.map(e=>({...e,completed:false}))}));
}));
app.get('/api/workouts',protect,wrap(async(req,res)=>{
 const q=req.user.role==='admin'?{}:req.user.role==='trainer'?{trainer:req.user._id}:{member:req.user._id,...(req.query.trainer?{trainer:req.query.trainer}:{})};
 res.json(await WorkoutPlan.find(q).populate('member','name').populate('trainer','name').sort({createdAt:-1}));
}));
app.patch('/api/workouts/:id/exercises/:index/completion',protect,allow('member'),wrap(async(req,res)=>{
 const index=Number(req.params.index);
 const plan=await WorkoutPlan.findOne({_id:req.params.id,member:req.user._id});
 if(!plan)return res.status(404).json({message:'KhÃ´ng tÃ¬m tháº¥y giÃ¡o Ã¡n cá»§a báº¡n'});
 if(!Number.isInteger(index)||index<0||index>=plan.exercises.length)return res.status(404).json({message:'KhÃ´ng tÃ¬m tháº¥y bÃ i táº­p'});
 plan.exercises[index].completed=Boolean(req.body.completed);
 await plan.save();
 res.json(plan);
}));
app.delete('/api/workouts/:id',protect,allow('trainer','admin'),wrap(async(req,res)=>{
 const q=req.user.role==='admin'?{_id:req.params.id}:{_id:req.params.id,trainer:req.user._id};
 await WorkoutPlan.findOneAndDelete(q);res.json({message:'ÄÃ£ xÃ³a giÃ¡o Ã¡n'});
}));

app.get('/api/payments',protect,wrap(async(req,res)=>{
 if(!['admin','member'].includes(req.user.role))return res.status(403).json({message:'Chá»‰ há»™i viÃªn vÃ  admin Ä‘Æ°á»£c xem thanh toÃ¡n'});
 const q=req.user.role==='admin'?{}:{member:req.user._id};
 res.json(await Payment.find(q).populate('member','name email phone').populate({path:'subscription',populate:[{path:'package',select:'name price type durationDays'},{path:'trainer',select:'name specialty'}]}).sort({createdAt:-1}));
}));
app.patch('/api/payments/:id/submit',protect,allow('member'),wrap(async(req,res)=>{
 const payment=await Payment.findOne({_id:req.params.id,member:req.user._id});
 if(!payment)return res.status(404).json({message:'KhÃ´ng tÃ¬m tháº¥y thanh toÃ¡n'});
 if(payment.method!=='bank_transfer')return res.status(400).json({message:'Thanh toÃ¡n nÃ y khÃ´ng dÃ¹ng chuyá»ƒn khoáº£n'});
 if(payment.status!=='pending')return res.status(400).json({message:'YÃªu cáº§u thanh toÃ¡n Ä‘Ã£ Ä‘Æ°á»£c gá»­i hoáº·c Ä‘Ã£ xá»­ lÃ½'});
 payment.status='awaiting_confirmation';await payment.save();
 res.json(payment);
}));
app.patch('/api/payments/:id/confirm',protect,allow('admin'),wrap(async(req,res)=>{
 const p=await Payment.findById(req.params.id);if(!p)return res.status(404).json({message:'KhÃ´ng tÃ¬m tháº¥y thanh toÃ¡n'});
 if(p.status==='paid')return res.status(409).json({message:'Thanh toÃ¡n Ä‘Ã£ Ä‘Æ°á»£c xÃ¡c nháº­n'});
 if(!['pending','awaiting_confirmation'].includes(p.status))return res.status(400).json({message:'Thanh toÃ¡n khÃ´ng á»Ÿ tráº¡ng thÃ¡i chá»'});
 const sub=await Subscription.findById(p.subscription).populate('package');
 if(!sub||sub.status!=='pending_payment')return res.status(409).json({message:'ÄÄƒng kÃ½ nÃ y khÃ´ng cÃ²n chá» thanh toÃ¡n'});
 p.status='paid';p.confirmedBy=req.user._id;p.paidAt=new Date();await p.save();
 const registeredAt=sub.startDate||sub.createdAt||p.createdAt||new Date();
 sub.startDate=registeredAt;sub.endDate=sub.endDate||new Date(registeredAt.getTime()+(sub.package.durationDays||30)*86400000);
 sub.status=sub.endDate<=new Date()?'expired':sub.type==='pt'?'pending_trainer':'active';await sub.save();await notify(sub.member,'ÄÄƒng kÃ½ thÃ nh cÃ´ng',sub.status==='expired'?`GÃ³i ${sub.package.name} Ä‘Ã£ háº¿t háº¡n tÃ­nh tá»« ngÃ y Ä‘Äƒng kÃ½.`:sub.type==='pt'?`ÄÃ£ thanh toÃ¡n gÃ³i ${sub.package.name}. GÃ³i PT Ä‘ang chá» huáº¥n luyá»‡n viÃªn xÃ¡c nháº­n.`:`ÄÃ£ thanh toÃ¡n gÃ³i ${sub.package.name}. GÃ³i táº­p cá»§a báº¡n Ä‘Ã£ Ä‘Æ°á»£c kÃ­ch hoáº¡t.`);if(sub.trainer&&['pending_trainer','active'].includes(sub.status))await notify(sub.trainer,'YÃªu cáº§u PT má»›i','Há»™i viÃªn má»›i Ä‘Äƒng kÃ½ gÃ³i PT, vui lÃ²ng xÃ¡c nháº­n.');
 res.json(p);
}));

const vietnamDayBounds=value=>{
 const day=value||new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return null;
 const [year,month,date]=day.split('-').map(Number);
 const start=new Date(Date.UTC(year,month-1,date)-7*60*60*1000);
 return {day,start,end:new Date(start.getTime()+24*60*60*1000)};
};
app.get('/api/attendance/overview',protect,wrap(async(req,res)=>{
 const today=vietnamDayBounds();
 if(req.user.role==='member'){
  const [subscriptions,records]=await Promise.all([
   Subscription.find({member:req.user._id,type:'gym',status:{$in:['active','expired']}}).populate('package','name').sort({startDate:-1}),
   Attendance.find({member:req.user._id}).populate({path:'subscription',populate:{path:'package',select:'name'}}).populate('checkedInBy','name').sort({checkedInAt:-1}).limit(2000)
  ]);
  const currentSubscription=subscriptions.find(item=>item.status==='active'&&item.endDate>new Date())||null;
  return res.json({day:today.day,currentSubscription,subscriptions,records});
 }
 const selected=vietnamDayBounds(req.query.day)||today;
 const [subscriptions,records]=await Promise.all([
  Subscription.find({type:'gym',status:'active',endDate:{$gt:new Date()}}).populate('member','name email').populate('package','name').sort({startDate:-1}),
  Attendance.find({checkedInAt:{$gte:selected.start,$lt:selected.end}}).populate('member','name email').populate({path:'subscription',populate:{path:'package',select:'name'}}).populate('checkedInBy','name').sort({checkedInAt:-1})
 ]);
 const [trainers,trainerRecords,myTrainerRecords]=await Promise.all([
  req.user.role==='admin'?User.find({role:'trainer',approved:true}).select('name email').sort({name:1}):Promise.resolve([]),
  req.user.role==='admin'?TrainerAttendance.find({checkedInAt:{$gte:selected.start,$lt:selected.end}}).populate('trainer','name email').populate('checkedInBy','name').sort({checkedInAt:-1}):Promise.resolve([]),
  req.user.role==='trainer'?TrainerAttendance.find({trainer:req.user._id}).sort({checkedInAt:-1}).limit(500):Promise.resolve([])
 ]);
 const [year,month,date]=selected.day.split('-').map(Number);
 const workday=new Date(Date.UTC(year,month-1,date)).getUTCDay()!==0;
 const [todayYear,todayMonth,todayDate]=today.day.split('-').map(Number);
 const todayWorkday=new Date(Date.UTC(todayYear,todayMonth-1,todayDate)).getUTCDay()!==0;
 const todayRecord=req.user.role==='trainer'?await TrainerAttendance.findOne({trainer:req.user._id,checkedInAt:{$gte:today.start,$lt:today.end}}):null;
 res.json({day:selected.day,today:today.day,subscriptions,records,trainers,trainerRecords,myTrainerRecords,workday,todayWorkday,trainerSince:req.user.createdAt,trainerCheckedInToday:Boolean(todayRecord)});
}));
app.get('/api/attendance',protect,wrap(async(req,res)=>{
 const q=req.user.role==='admin'?{}:{member:req.user._id};
 res.json(await Attendance.find(q).populate('member','name email').populate({path:'subscription',populate:{path:'package',select:'name'}}).populate('checkedInBy','name').sort({checkedInAt:-1}).limit(300));
}));
app.post('/api/attendance',protect,allow('admin','member'),wrap(async(req,res)=>{
 const memberId=req.user.role==='member'?req.user._id:req.body.memberId;
 const subscriptionQuery={member:memberId,type:'gym',status:'active',endDate:{$gt:new Date()}};
 if(req.body.subscriptionId)subscriptionQuery._id=req.body.subscriptionId;
 const sub=await Subscription.findOne(subscriptionQuery);
 if(!sub)return res.status(400).json({message:'Há»™i viÃªn khÃ´ng cÃ³ gÃ³i Gym Ä‘ang hoáº¡t Ä‘á»™ng'});
 const today=vietnamDayBounds();
 if(await Attendance.exists({member:sub.member,checkedInAt:{$gte:today.start,$lt:today.end}}))return res.status(409).json({message:'Há»™i viÃªn Ä‘Ã£ Ä‘iá»ƒm danh hÃ´m nay'});
 const attendance=await Attendance.create({member:sub.member,subscription:sub._id,checkedInBy:req.user._id});
 await notify(sub.member,'Äiá»ƒm danh thÃ nh cÃ´ng','GymPro Ä‘Ã£ ghi nháº­n lÆ°á»£t táº­p hÃ´m nay.');
 res.status(201).json(attendance);
}));
app.post('/api/trainer-attendance',protect,allow('admin','trainer'),wrap(async(req,res)=>{
 const trainerId=req.user.role==='trainer'?req.user._id:req.body.trainerId;
 const trainer=await User.findOne({_id:trainerId,role:'trainer',approved:true});
 if(!trainer)return res.status(404).json({message:'KhÃ´ng tÃ¬m tháº¥y PT Ä‘ang hoáº¡t Ä‘á»™ng'});
 const today=vietnamDayBounds();
 const [year,month,date]=today.day.split('-').map(Number);
 if(new Date(Date.UTC(year,month-1,date)).getUTCDay()===0)return res.status(400).json({message:'Chá»§ nháº­t lÃ  ngÃ y nghá»‰ theo lá»‹ch lÃ m viá»‡c cá»‘ Ä‘á»‹nh'});
 if(await TrainerAttendance.exists({trainer:trainer._id,checkedInAt:{$gte:today.start,$lt:today.end}}))return res.status(409).json({message:'PT Ä‘Ã£ Ä‘iá»ƒm danh hÃ´m nay'});
 const attendance=await TrainerAttendance.create({trainer:trainer._id,checkedInBy:req.user._id});
 if(req.user.role==='admin')await notify(trainer._id,'Äiá»ƒm danh ca lÃ m','Admin Ä‘Ã£ ghi nháº­n Ä‘iá»ƒm danh ca lÃ m hÃ´m nay.');
 res.status(201).json(attendance);
}));

app.get('/api/notifications',protect,wrap(async(req,res)=>res.json(await Notification.find({user:req.user._id}).sort({createdAt:-1}).limit(100))));
app.patch('/api/notifications/read-all',protect,wrap(async(req,res)=>{
 await Notification.updateMany({user:req.user._id,read:false},{read:true});
 res.json({message:'ÄÃ£ Ä‘Ã¡nh dáº¥u táº¥t cáº£ thÃ´ng bÃ¡o lÃ  Ä‘Ã£ Ä‘á»c'});
}));
app.patch('/api/notifications/:id/read',protect,wrap(async(req,res)=>res.json(await Notification.findOneAndUpdate({_id:req.params.id,user:req.user._id},{read:true},{new:true}))));
app.get('/api/activity/unread-counts',protect,wrap(async(req,res)=>{
 const messageQuery={sender:{$ne:req.user._id},read:{$ne:true}};
 if(req.user.role==='member')messageQuery.member=req.user._id;
 else if(req.user.role==='trainer')messageQuery.trainer=req.user._id;
 const [notifications,messages]=await Promise.all([
  Notification.countDocuments({user:req.user._id,read:false}),
  Message.countDocuments(messageQuery)
 ]);
 res.json({notifications,messages});
}));
app.post('/api/notifications',protect,allow('admin'),wrap(async(req,res)=>{
 const {userId,title,message}=req.body;
 const targets=userId?[userId]:(await User.find({role:{$in:['member','trainer']}})).map(u=>u._id);
 await Notification.insertMany(targets.map(user=>({user,title,message})));res.json({message:'ÄÃ£ gá»­i thÃ´ng bÃ¡o'});
}));

app.get('/api/messages/threads',protect,wrap(async(req,res)=>{
 const q={type:'pt'};
 if(req.user.role==='member')q.member=req.user._id;
 else if(req.user.role==='trainer')q.trainer=req.user._id;
 const subscriptions=await Subscription.find(q).populate('member','name role').populate('trainer','name role').sort({updatedAt:-1});
 const seen=new Set();
 const threads=subscriptions.filter(s=>s.member&&s.trainer).filter(s=>{const key=`${s.member._id}:${s.trainer._id}`;if(seen.has(key))return false;seen.add(key);return true;}).map(s=>({member:s.member,trainer:s.trainer}));
 const direct=await Message.find({$or:[{member:req.user._id},{trainer:req.user._id}]}).populate('member','name role').populate('trainer','name role').sort({createdAt:-1});
 direct.forEach(m=>{if(!m.member||!m.trainer)return;const key=`${m.member._id}:${m.trainer._id}`;if(!seen.has(key)){seen.add(key);threads.push({member:m.member,trainer:m.trainer});}});
 res.json(threads);
}));
app.get('/api/messages',protect,wrap(async(req,res)=>{
 const {memberId,trainerId}=req.query;
 if(!memberId||!trainerId)return res.status(400).json({message:'Missing member or trainer'});
 const hasAdminPartner=Boolean(await User.exists({_id:{$in:[memberId,trainerId]},role:'admin'}));
 const isAdminDirect=hasAdminPartner&&[String(memberId),String(trainerId)].includes(String(req.user._id));
 if(!isAdminDirect){
  if(req.user.role==='member'&&String(req.user._id)!==memberId)return res.status(403).json({message:'You cannot view this conversation'});
  if(req.user.role==='trainer'&&String(req.user._id)!==trainerId)return res.status(403).json({message:'You cannot view this conversation'});
  const hasAssignment=await Subscription.exists({member:memberId,trainer:trainerId,type:'pt'});
  if(!hasAssignment)return res.status(404).json({message:'PT conversation not found'});
 }
 await Message.updateMany({member:memberId,trainer:trainerId,sender:{$ne:req.user._id},read:{$ne:true}},{read:true});
 res.json(await Message.find({member:memberId,trainer:trainerId}).populate('sender','name role').sort({createdAt:1}));
}));
app.get('/api/messages/recipients',protect,wrap(async(req,res)=>{
 const role=req.query.role;
 const allowed=req.user.role==='admin'?['member','trainer']:req.user.role==='member'?['admin','trainer']:['admin','member'];
 if(!allowed.includes(role))return res.status(403).json({message:'Recipient type is not allowed'});
 if(req.user.role==='admin'){
  const query={role};if(role==='trainer')query.approved=true;
  return res.json(await User.find(query).select('_id name email role').sort({name:1}));
 }
 if(role==='admin')return res.json(await User.find({role:'admin'}).select('_id name email role').sort({name:1}));
 const assignment=req.user.role==='member'?{member:req.user._id,trainer:{$exists:true}}:{trainer:req.user._id,member:{$exists:true}};
 const subscriptions=await Subscription.find({...assignment,type:'pt'}).select('member trainer');
 const ids=[...new Set(subscriptions.map(s=>String(req.user.role==='member'?s.trainer:s.member)).filter(Boolean))];
 const targetRole=req.user.role==='member'?'trainer':'member';
 const query={_id:{$in:ids},role:targetRole};if(targetRole==='trainer')query.approved=true;
 res.json(await User.find(query).select('_id name email role').sort({name:1}));
}));
app.post('/api/messages/start',protect,allow('admin','member','trainer'),wrap(async(req,res)=>{
 const {recipientId,body}=req.body;const text=String(body||'').trim();
 if(!recipientId||!text)return res.status(400).json({message:'Choose a recipient and enter a message'});
 if(text.length>2000)return res.status(400).json({message:'Message is limited to 2000 characters'});
 const allowedRecipientRoles=req.user.role==='admin'?['member','trainer']:req.user.role==='member'?['admin','trainer']:['admin','member'];
 const recipient=await User.findOne({_id:recipientId,role:{$in:allowedRecipientRoles}}).select('name role');
 if(!recipient)return res.status(404).json({message:'Recipient not found'});
 if(req.user.role!=='admin'&&recipient.role!=='admin'){
  const match=req.user.role==='member'?{member:req.user._id,trainer:recipient._id,type:'pt'}:{member:recipient._id,trainer:req.user._id,type:'pt'};
  if(!await Subscription.exists(match))return res.status(403).json({message:'You can only message your assigned PT or member'});
 }
 const member=recipient.role==='member'?recipient:req.user.role==='member'?req.user:recipient.role==='admin'&&req.user.role==='trainer'?recipient:req.user;
 const trainer=recipient.role==='trainer'?recipient:req.user.role==='trainer'?req.user:recipient.role==='admin'&&req.user.role==='member'?recipient:req.user;
 const message=await Message.create({member:member._id,trainer:trainer._id,sender:req.user._id,body:text});
 await notify(recipient._id,'Tin nháº¯n má»›i',`${req.user.name}: ${text.slice(0,120)}`);
 res.status(201).json({thread:{member:{_id:member._id,name:member.name,role:member.role},trainer:{_id:trainer._id,name:trainer.name,role:trainer.role}},message:await message.populate('sender','name role')});
}));
app.post('/api/messages',protect,wrap(async(req,res)=>{
 const {memberId,trainerId,body}=req.body;
 const text=String(body||'').trim();
 if(!memberId||!trainerId||!text)return res.status(400).json({message:'Please enter a message'});
 if(text.length>2000)return res.status(400).json({message:'Message is limited to 2000 characters'});
 const hasAdminPartner=Boolean(await User.exists({_id:{$in:[memberId,trainerId]},role:'admin'}));
 const isAdminDirect=hasAdminPartner&&[String(memberId),String(trainerId)].includes(String(req.user._id));
 if(!isAdminDirect){
  if(req.user.role==='member'&&String(req.user._id)!==String(memberId))return res.status(403).json({message:'You cannot send in this conversation'});
  if(req.user.role==='trainer'&&String(req.user._id)!==String(trainerId))return res.status(403).json({message:'You cannot send in this conversation'});
  const assigned=await Subscription.exists({member:memberId,trainer:trainerId,type:'pt'});
  if(!assigned)return res.status(403).json({message:'Member and PT are not assigned to each other'});
 }
 const message=await Message.create({member:memberId,trainer:trainerId,sender:req.user._id,body:text});
 const recipientId=String(req.user._id)===String(memberId)?trainerId:memberId;
 await notify(recipientId,'Tin nháº¯n má»›i',`${req.user.name}: ${text.slice(0,120)}`);
 res.status(201).json(await message.populate('sender','name role'));
}));app.post('/api/reviews',protect,allow('member'),wrap(async(req,res)=>{
 const {appointmentId,rating,comment}=req.body;
 const attended=await Appointment.findOne({_id:appointmentId,member:req.user._id,status:'completed'});
 if(!attended)return res.status(400).json({message:'Chá»‰ cÃ³ thá»ƒ Ä‘Ã¡nh giÃ¡ buá»•i PT báº¡n Ä‘Ã£ hoÃ n thÃ nh'});
 if(await Review.exists({appointment:attended._id}))return res.status(409).json({message:'Báº¡n Ä‘Ã£ Ä‘Ã¡nh giÃ¡ buá»•i táº­p nÃ y'});
 res.status(201).json(await Review.create({member:req.user._id,trainer:attended.trainer,appointment:attended._id,rating,comment}));
}));
app.get('/api/reviews/mine',protect,allow('member'),wrap(async(req,res)=>res.json(await Review.find({member:req.user._id}).select('appointment trainer rating comment'))));
app.get('/api/reviews',wrap(async(req,res)=>res.json(await Review.find(req.query.trainer?{trainer:req.query.trainer}:{}).populate('member','name').populate('trainer','name').sort({createdAt:-1}))));
app.get('/api/promotions',protect,allow('admin'),wrap(async(req,res)=>res.json(await Promotion.find().sort({createdAt:-1}))));
app.post('/api/promotions/validate',protect,allow('member'),wrap(async(req,res)=>{const code=String(req.body.code||'').trim().toUpperCase();const p=await Promotion.findOne({code,active:true});const now=new Date();if(!p||(p.startAt&&p.startAt>now)||(p.endAt&&p.endAt<now)||(p.usageLimit&&p.usedCount>=p.usageLimit))return res.status(404).json({message:'MÃ£ khuyáº¿n mÃ£i khÃ´ng há»£p lá»‡ hoáº·c Ä‘Ã£ háº¿t háº¡n'});res.json({code:p.code,discountType:p.discountType,discountValue:p.discountValue});}));
app.post('/api/promotions',protect,allow('admin'),wrap(async(req,res)=>{if(req.body.discountType==='percent'&&Number(req.body.discountValue)>100)return res.status(400).json({message:'Má»©c giáº£m pháº§n trÄƒm tá»‘i Ä‘a lÃ  100'});if(req.body.startAt&&req.body.endAt&&new Date(req.body.startAt)>=new Date(req.body.endAt))return res.status(400).json({message:'NgÃ y káº¿t thÃºc pháº£i sau ngÃ y báº¯t Ä‘áº§u'});res.status(201).json(await Promotion.create(req.body));}));
app.patch('/api/promotions/:id',protect,allow('admin'),wrap(async(req,res)=>{if(req.body.discountType==='percent'&&Number(req.body.discountValue)>100)return res.status(400).json({message:'Má»©c giáº£m pháº§n trÄƒm tá»‘i Ä‘a lÃ  100'});if(req.body.startAt&&req.body.endAt&&new Date(req.body.startAt)>=new Date(req.body.endAt))return res.status(400).json({message:'NgÃ y káº¿t thÃºc pháº£i sau ngÃ y báº¯t Ä‘áº§u'});const p=await Promotion.findByIdAndUpdate(req.params.id,req.body,{new:true,runValidators:true});if(!p)return res.status(404).json({message:'KhÃ´ng tÃ¬m tháº¥y khuyáº¿n mÃ£i'});res.json(p)}));
app.delete('/api/promotions/:id',protect,allow('admin'),wrap(async(req,res)=>{const p=await Promotion.findByIdAndUpdate(req.params.id,{active:false},{new:true});if(!p)return res.status(404).json({message:'KhÃ´ng tÃ¬m tháº¥y khuyáº¿n mÃ£i'});res.json(p)}));
app.get('/api/dashboard',protect,allow('admin'),wrap(async(req,res)=>{
 const now=new Date(),monthStart=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));
 await Subscription.updateMany({status:{$in:['active','pending_trainer']},endDate:{$lte:now}},{$set:{status:'expired'}});
 const dayStart=new Date(now);dayStart.setHours(0,0,0,0);const dayEnd=new Date(dayStart);dayEnd.setDate(dayEnd.getDate()+1);
 const [members,trainers,activeSubscriptions,pendingSubscriptions,packages,appointments,completedAppointments,upcomingAppointments,noShows,paid,monthPaid,pendingPayments,todayAttendance,ratings,workoutProgress,subscriptionStatus,recent,recentMembers,recentReviews,trainerRatings]=await Promise.all([
  User.countDocuments({role:'member'}),User.countDocuments({role:'trainer',approved:true}),
  Subscription.countDocuments({status:'active'}),Subscription.countDocuments({status:'pending_trainer'}),Package.countDocuments({active:true}),
  Appointment.countDocuments(),Appointment.countDocuments({status:'completed'}),Appointment.countDocuments({status:{$in:['pending','confirmed']},startAt:{$gte:now}}),Appointment.countDocuments({status:'no_show'}),
  Payment.aggregate([{$match:{status:'paid'}},{$group:{_id:null,total:{$sum:'$amount'}}}]),
  Payment.aggregate([{$match:{status:'paid',createdAt:{$gte:monthStart}}},{$group:{_id:null,total:{$sum:'$amount'}}}]),
  Payment.countDocuments({status:{$in:['pending','awaiting_confirmation']}}),Attendance.countDocuments({checkedInAt:{$gte:dayStart,$lt:dayEnd}}),
  Review.aggregate([{$group:{_id:null,average:{$avg:'$rating'},count:{$sum:1}}}]),
  WorkoutPlan.aggregate([{$unwind:'$exercises'},{$group:{_id:null,total:{$sum:1},completed:{$sum:{$cond:['$exercises.completed',1,0]}}}}]),
  Subscription.aggregate([{$group:{_id:'$status',count:{$sum:1}}}]),
  Payment.find().populate('member','name').populate({path:'subscription',populate:{path:'package',select:'name'}}).sort({createdAt:-1}).limit(6),
  User.find({role:'member'}).select('name email createdAt').sort({createdAt:-1}).limit(6),
  Review.find().populate('member','name').populate('trainer','name').sort({createdAt:-1}).limit(6),
  Review.aggregate([{$group:{_id:'$trainer',average:{$avg:'$rating'},count:{$sum:1}}},{$sort:{average:-1,count:-1}},{$limit:8},{$lookup:{from:'users',localField:'_id',foreignField:'_id',as:'profile'}},{$unwind:'$profile'},{$project:{_id:0,trainerId:'$_id',name:'$profile.name',specialty:'$profile.specialty',average:1,count:1}}])
 ]);
 const monthly=await Payment.aggregate([{$match:{status:'paid'}},{$group:{_id:{$dateToString:{format:'%Y-%m',date:'$createdAt'}},revenue:{$sum:'$amount'}}},{$sort:{_id:-1}},{$limit:12}]);monthly.reverse();
 const workout=workoutProgress[0]||{total:0,completed:0};
 res.json({members,trainers,activeSubscriptions,pendingSubscriptions,packages,appointments,completedAppointments,upcomingAppointments,noShows,revenue:paid[0]?.total||0,monthRevenue:monthPaid[0]?.total||0,pendingPayments,todayAttendance,averageRating:ratings[0]?.average||0,reviewCount:ratings[0]?.count||0,workoutProgress:{...workout,percent:workout.total?Math.round(workout.completed/workout.total*100):0},subscriptionStatus,monthly,recent,recentMembers,recentReviews,trainerRatings});
}));

app.use((req,res)=>res.status(404).json({message:'API khÃ´ng tá»“n táº¡i'}));
app.use((err,req,res,next)=>{console.error(err);res.status(err.status||(err.code===11000?409:err.name==='ValidationError'?400:500)).json({message:err.code===11000?'Dá»¯ liá»‡u bá»‹ trÃ¹ng':err.message||'Lá»—i mÃ¡y chá»§'});});
const port=process.env.PORT||5000;
const starterGymPackages=[
 {name:'Gym Tr\u1ea3i nghi\u1ec7m 1 ng\u00e0y',type:'gym',price:50000,durationDays:1,sessions:0,description:'V\u00e9 tr\u1ea3i nghi\u1ec7m ph\u00f2ng t\u1eadp trong 1 ng\u00e0y.',benefits:['S\u1eed d\u1ee5ng thi\u1ebft b\u1ecb gym trong 1 ng\u00e0y']},
 {name:'Gym 3 Th\u00e1ng',type:'gym',price:999000,durationDays:90,sessions:0,description:"\u01afu \u0111\u00e3i g\u00f3i 3 th\u00e1ng: ti\u1ebft ki\u1ec7m 198.000\u20ab so v\u1edbi mua l\u1ebb theo th\u00e1ng.",benefits:["S\u1eed d\u1ee5ng thi\u1ebft b\u1ecb gym","T\u1ee7 \u0111\u1ed3 c\u00e1 nh\u00e2n","Ti\u1ebft ki\u1ec7m 198.000\u20ab so v\u1edbi mua l\u1ebb theo th\u00e1ng"]},
 {name:'Gym 6 Th\u00e1ng',type:'gym',price:1899000,durationDays:180,sessions:0,description:"\u01afu \u0111\u00e3i g\u00f3i 6 th\u00e1ng: ti\u1ebft ki\u1ec7m 495.000\u20ab so v\u1edbi mua l\u1ebb theo th\u00e1ng.",benefits:["S\u1eed d\u1ee5ng thi\u1ebft b\u1ecb gym","T\u1ee7 \u0111\u1ed3 c\u00e1 nh\u00e2n","Ti\u1ebft ki\u1ec7m 495.000\u20ab so v\u1edbi mua l\u1ebb theo th\u00e1ng"]},
 {name:'Gym 12 Th\u00e1ng',type:'gym',price:3499000,durationDays:365,sessions:0,description:"\u01afu \u0111\u00e3i g\u00f3i 12 th\u00e1ng: ti\u1ebft ki\u1ec7m 1.289.000\u20ab so v\u1edbi mua l\u1ebb theo th\u00e1ng.",benefits:["S\u1eed d\u1ee5ng thi\u1ebft b\u1ecb gym","T\u1ee7 \u0111\u1ed3 c\u00e1 nh\u00e2n","Ti\u1ebft ki\u1ec7m 1.289.000\u20ab so v\u1edbi mua l\u1ebb theo th\u00e1ng - \u01afu \u0111\u00e3i t\u1ed1t nh\u1ea5t"]},
 {name:'Gym C\u01a1 B\u1ea3n 1 Th\u00e1ng',type:'gym',price:399000,durationDays:30,sessions:0,description:'T\u1eadp luy\u1ec7n t\u1ea1i ph\u00f2ng gym trong 30 ng\u00e0y.',benefits:['S\u1eed d\u1ee5ng thi\u1ebft b\u1ecb gym','T\u1ee7 \u0111\u1ed3 c\u00e1 nh\u00e2n']}
];
mongoose.connect(process.env.MONGO_URI).then(async()=>{
 await TrainerSchedule.init();
 await Promise.all(starterGymPackages.map(pkg=>Package.updateOne({name:pkg.name},{$set:pkg,active:true},{upsert:true})));
 await Package.updateMany({$or:[{type:"pt"},{type:"gym",durationDays:{$nin:[1,30,90,180,365]}}]},{$set:{active:false}});
 app.listen(port,()=>console.log(`GymPro API running: http://localhost:${port}`));
}).catch(e=>{console.error('MongoDB connection failed:',e.message);process.exit(1)});

