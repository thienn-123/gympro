import mongoose from 'mongoose';import dotenv from 'dotenv';import bcrypt from 'bcryptjs';
import {User,Package} from './models.js';
dotenv.config();await mongoose.connect(process.env.MONGO_URI);
const hash=await bcrypt.hash('Admin123!',10);
for(const u of [
{name:'Quản trị viên GymPro',email:'admin@gympro.com',role:'admin'},
{name:'Nguyễn Minh PT',email:'trainer@gympro.com',role:'trainer',specialty:'Tăng cơ, giảm mỡ',experience:'5 năm',bio:'Chuyên xây dựng chương trình tăng cơ và giảm mỡ bền vững. Theo sát kỹ thuật, điều chỉnh bài tập theo thể lực và mục tiêu của từng hội viên.',certificates:['Chứng chỉ Huấn luyện viên thể hình quốc tế']},
{name:'Trần Hoàng Nam',email:'trainer.nam@gympro.com',role:'trainer',specialty:'Sức mạnh, thể hình',experience:'7 năm',bio:'Đồng hành cùng người tập từ cơ bản đến nâng cao, tập trung vào kỹ thuật an toàn và phát triển sức mạnh toàn thân.',certificates:['Chứng chỉ Strength & Conditioning']},
{name:'Lê Thu Hà',email:'trainer.ha@gympro.com',role:'trainer',specialty:'Fitness nữ, giảm mỡ',experience:'4 năm',bio:'Thiết kế lịch tập linh hoạt cho người mới bắt đầu và hội viên nữ, kết hợp sức mạnh, vận động và thói quen tập bền vững.',certificates:['Chứng chỉ Personal Training']},
{name:'Phạm Quốc Huy',email:'trainer.huy@gympro.com',role:'trainer',specialty:'Thể lực, phục hồi vận động',experience:'6 năm',bio:'Tập trung cải thiện thể lực, độ linh hoạt và khả năng vận động. Hướng dẫn tiến bộ từng bước với cường độ phù hợp.',certificates:['Chứng chỉ Fitness & Mobility']},
{name:'Trần Hội Viên',email:'member@gympro.com',role:'member',phone:'0900000000',goal:'Tăng cơ'}
]) await User.updateOne({email:u.email},{$set:{...u,password:hash,approved:true}},{upsert:true});
const packs=[
{name:'Gym Tr\u1ea3i nghi\u1ec7m 1 ng\u00e0y',type:'gym',price:50000,durationDays:1,sessions:0,description:'V\u00e9 tr\u1ea3i nghi\u1ec7m ph\u00f2ng t\u1eadp trong 1 ng\u00e0y',benefits:['S\u1eed d\u1ee5ng thi\u1ebft b\u1ecb gym trong 1 ng\u00e0y']},
{name:'Gym 3 Th\u00e1ng',type:'gym',price:999000,durationDays:90,sessions:0,description:"\u01afu \u0111\u00e3i g\u00f3i 3 th\u00e1ng: ti\u1ebft ki\u1ec7m 198.000\u20ab so v\u1edbi mua l\u1ebb theo th\u00e1ng.",benefits:["S\u1eed d\u1ee5ng thi\u1ebft b\u1ecb gym","T\u1ee7 \u0111\u1ed3 c\u00e1 nh\u00e2n","Ti\u1ebft ki\u1ec7m 198.000\u20ab so v\u1edbi mua l\u1ebb theo th\u00e1ng"]},
{name:'Gym 6 Th\u00e1ng',type:'gym',price:1899000,durationDays:180,sessions:0,description:"\u01afu \u0111\u00e3i g\u00f3i 6 th\u00e1ng: ti\u1ebft ki\u1ec7m 495.000\u20ab so v\u1edbi mua l\u1ebb theo th\u00e1ng.",benefits:["S\u1eed d\u1ee5ng thi\u1ebft b\u1ecb gym","T\u1ee7 \u0111\u1ed3 c\u00e1 nh\u00e2n","Ti\u1ebft ki\u1ec7m 495.000\u20ab so v\u1edbi mua l\u1ebb theo th\u00e1ng"]},
{name:'Gym 12 Th\u00e1ng',type:'gym',price:3499000,durationDays:365,sessions:0,description:"\u01afu \u0111\u00e3i g\u00f3i 12 th\u00e1ng: ti\u1ebft ki\u1ec7m 1.289.000\u20ab so v\u1edbi mua l\u1ebb theo th\u00e1ng.",benefits:["S\u1eed d\u1ee5ng thi\u1ebft b\u1ecb gym","T\u1ee7 \u0111\u1ed3 c\u00e1 nh\u00e2n","Ti\u1ebft ki\u1ec7m 1.289.000\u20ab so v\u1edbi mua l\u1ebb theo th\u00e1ng - \u01afu \u0111\u00e3i t\u1ed1t nh\u1ea5t"]},
{name:'Gym C\u01a1 B\u1ea3n 1 Th\u00e1ng',type:'gym',price:399000,durationDays:30,sessions:0,description:'T\u1eadp luy\u1ec7n t\u1ea1i ph\u00f2ng gym trong 30 ng\u00e0y',benefits:['S\u1eed d\u1ee5ng thi\u1ebft b\u1ecb gym','T\u1ee7 \u0111\u1ed3 c\u00e1 nh\u00e2n']}
];
for(const p of packs)await Package.updateOne({name:p.name},{$set:p},{upsert:true});
await Package.updateMany({$or:[{type:"pt"},{type:"gym",durationDays:{$nin:[1,30,90,180,365]}}]},{$set:{active:false}});
console.log('Seed hoàn tất. Mật khẩu demo: Admin123!');await mongoose.disconnect();
