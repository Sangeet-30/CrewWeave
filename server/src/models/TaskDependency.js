import mongoose from 'mongoose';

const taskDependencySchema = new mongoose.Schema(
  {
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
      index: true,
    },
    dependsOnTask: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
      index: true,
    },
    dependencyType: {
      type: String,
      enum: ['blocks', 'blocked_by', 'relates_to'],
      default: 'blocks',
    },
  },
  {
    timestamps: true,
  }
);

taskDependencySchema.index({ task: 1, dependsOnTask: 1 }, { unique: true });

const TaskDependency = mongoose.model('TaskDependency', taskDependencySchema);
export default TaskDependency;
