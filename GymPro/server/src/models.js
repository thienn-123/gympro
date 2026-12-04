import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const userSchema = new Schema({
  name:{type:String,required:true,trim:true}, email:{type:String,required:true,unique:true,lowercase:true},
  password:{type:String,required:true}, role:{type:String,enum:['admin','trainer','member'],default:'member'},
  phone:String, avatar:String, bio:String, specialty:String, experience:String, certificates:[String],
  height:Number, weight:Number, goal:String, approved:{type:Boolean,default:true}
},{timestamps:true});

const packageSchema = new Schema({
  name:{type:String,required:true}, type:{type:String,enum:['gym','pt'],required:true},
  price:{type:Number,required:true,min:0}, durationDays:{type:Number,default:30},
  sessions:{type:Number,default:0}, description:String, benefits:[String], active:{type:Boolean,default:true}
},{timestamps:true});

const subscriptionSchema = new Schema({
  member:{type:Schema.Types.ObjectId,ref:'User',required:true},
  trainer:{type:Schema.Types.ObjectId,ref:'User',default:null},
  package:{type:Schema.Types.ObjectId,ref:'Package',required:true},
  type:{type:String,enum:['gym','pt'],required:true},
  trainingGoal:{type:String,enum:['muscle_gain','fat_loss','health']},
  status:{type:String,enum:['pending_payment','pending_trainer','active','expired','rejected','cancelled'],default:'pending_payment'},
  startDate:Date,endDate:Date,totalSessions:{type:Number,default:0},remainingSessions:{type:Number,default:0},promotionCode:String,discountAmount:{type:Number,default:0}
},{timestamps:true});

const appointmentSchema = new Schema({
  member:{type:Schema.Types.ObjectId,ref:'User',required:true},
  trainer:{type:Schema.Types.ObjectId,ref:'User',required:true},
  subscription:{type:Schema.Types.ObjectId,ref:'Subscription',required:true},
  startAt:{type:Date,required:true}, endAt:{type:Date,required:true},
  timePending:{type:Boolean,default:false},
  status:{type:String,enum:['pending','confirmed','completed','cancelled','rejected','no_show'],default:'pending'},
  note:String, trainerNote:String, sessionDeducted:{type:Boolean,default:false}
},{timestamps:true});

const scheduleSchema = new Schema({
  trainer:{type:Schema.Types.ObjectId,ref:'User',required:true},
  startAt:{type:Date,required:true},endAt:{type:Date,required:true},available:{type:Boolean,default:true},
  isBookingSlot:{type:Boolean,default:false},bookingSlotKey:{type:String}
},{timestamps:true});
scheduleSchema.index({bookingSlotKey:1},{unique:true,sparse:true});

const leaveRequestSchema = new Schema({
  trainer:{type:Schema.Types.ObjectId,ref:'User',required:true},
  startDate:{type:Date,required:true},endDate:{type:Date,required:true},
  reason:{type:String,required:true,trim:true,maxlength:500},
  status:{type:String,enum:['pending','approved','rejected'],default:'pending'},
  reviewedBy:{type:Schema.Types.ObjectId,ref:'User'},reviewedAt:Date
},{timestamps:true});

const workoutSchema = new Schema({
  member:{type:Schema.Types.ObjectId,ref:'User',required:true},
  trainer:{type:Schema.Types.ObjectId,ref:'User',required:true},
  title:{type:String,required:true},description:String,workoutDate:{type:String,required:true},
  exercises:[{name:String,sets:Number,reps:String,weight:String,rest:String,note:String,completed:{type:Boolean,default:false}}]
},{timestamps:true});

const paymentSchema = new Schema({
  member:{type:Schema.Types.ObjectId,ref:'User',required:true},
  subscription:{type:Schema.Types.ObjectId,ref:'Subscription',required:true},
  amount:{type:Number,required:true},method:{type:String,enum:['cash','bank_transfer'],default:'cash'},
  status:{type:String,enum:['pending','awaiting_confirmation','paid','refunded'],default:'pending'},confirmedBy:{type:Schema.Types.ObjectId,ref:'User'},paidAt:Date
},{timestamps:true});

const attendanceSchema = new Schema({
  member:{type:Schema.Types.ObjectId,ref:'User',required:true},
  subscription:{type:Schema.Types.ObjectId,ref:'Subscription',required:true},
  checkedInAt:{type:Date,default:Date.now},checkedInBy:{type:Schema.Types.ObjectId,ref:'User',required:true}
},{timestamps:true});
attendanceSchema.index({member:1,subscription:1,checkedInAt:1});

const trainerAttendanceSchema = new Schema({
  trainer:{type:Schema.Types.ObjectId,ref:'User',required:true},
  checkedInAt:{type:Date,default:Date.now},checkedInBy:{type:Schema.Types.ObjectId,ref:'User',required:true}
},{timestamps:true});
trainerAttendanceSchema.index({trainer:1,checkedInAt:1});

const notificationSchema = new Schema({
  user:{type:Schema.Types.ObjectId,ref:'User',required:true},title:String,message:String,read:{type:Boolean,default:false}
},{timestamps:true});

const messageSchema = new Schema({
  member:{type:Schema.Types.ObjectId,ref:'User',required:true},
  trainer:{type:Schema.Types.ObjectId,ref:'User',required:true},
  sender:{type:Schema.Types.ObjectId,ref:'User',required:true},
  body:{type:String,required:true,trim:true,maxlength:2000},read:{type:Boolean,default:false}
},{timestamps:true});
messageSchema.index({member:1,trainer:1,createdAt:1});

const reviewSchema = new Schema({
  member:{type:Schema.Types.ObjectId,ref:'User',required:true},
  trainer:{type:Schema.Types.ObjectId,ref:'User',required:true},
  appointment:{type:Schema.Types.ObjectId,ref:'Appointment'},
  rating:{type:Number,min:1,max:5,required:true},comment:String
},{timestamps:true});
reviewSchema.index({appointment:1},{unique:true,sparse:true});

const promotionSchema = new Schema({
  code:{type:String,required:true,unique:true,uppercase:true,trim:true},discountType:{type:String,enum:['percent','amount'],default:'percent'},
  discountValue:{type:Number,required:true,min:0},startAt:Date,endAt:Date,usageLimit:{type:Number,min:1},usedCount:{type:Number,default:0},active:{type:Boolean,default:true}
},{timestamps:true});

export const User=model('User',userSchema);
export const Package=model('Package',packageSchema);
export const Subscription=model('Subscription',subscriptionSchema);
export const Appointment=model('Appointment',appointmentSchema);
export const TrainerSchedule=model('TrainerSchedule',scheduleSchema);
export const LeaveRequest=model('LeaveRequest',leaveRequestSchema);
export const WorkoutPlan=model('WorkoutPlan',workoutSchema);
export const Payment=model('Payment',paymentSchema);
export const Attendance=model('Attendance',attendanceSchema);
export const TrainerAttendance=model('TrainerAttendance',trainerAttendanceSchema);
export const Notification=model('Notification',notificationSchema);
export const Message=model('Message',messageSchema);
export const Review=model('Review',reviewSchema);
export const Promotion=model('Promotion',promotionSchema);
