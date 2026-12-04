import mongoose from 'mongoose';
import dotenv from 'dotenv';
import {Notification} from './models.js';
import {repairTextEncoding} from './repairTextEncoding.js';

dotenv.config();

const applyChanges = process.argv.includes('--apply');
const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
if (!uri) throw new Error('Set MONGODB_URI (or MONGO_URI) in server/.env before running this migration.');

await mongoose.connect(uri, {serverSelectionTimeoutMS: 10000});
try {
  const cursor = Notification.find({}).select('_id title message').lean().cursor();
  const updates = [];
  for await (const notification of cursor) {
    const title = repairTextEncoding(notification.title);
    const message = repairTextEncoding(notification.message);
    if (title !== notification.title || message !== notification.message) {
      updates.push({
        updateOne: {
          filter: {_id: notification._id},
          update: {$set: {title, message}},
        },
      });
      if (updates.length <= 5) {
        console.log(JSON.stringify({
          id: String(notification._id),
          before: {title: notification.title, message: notification.message},
          after: {title, message},
        }, null, 2));
      }
    }
  }

  console.log(`${updates.length} notification(s) ${applyChanges ? 'will be updated' : 'would be updated'}.`);
  if (applyChanges && updates.length) {
    const result = await Notification.bulkWrite(updates, {ordered: false});
    console.log(`Updated ${result.modifiedCount} notification(s).`);
  } else if (!applyChanges) {
    console.log('Preview only. Run with --apply to write the repaired text.');
  }
} finally {
  await mongoose.disconnect();
}
