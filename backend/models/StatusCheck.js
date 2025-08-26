const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

const statusCheckSchema = new mongoose.Schema({
  id: {
    type: String,
    default: uuidv4,
    unique: true,
    required: true
  },
  client_name: {
    type: String,
    required: [true, 'Client name is required'],
    trim: true,
    maxlength: [100, 'Client name cannot exceed 100 characters']
  },
  timestamp: {
    type: Date,
    default: Date.now,
    required: true
  }
}, {
  timestamps: true, // Adds createdAt and updatedAt
  toJSON: { 
    transform: function(doc, ret) {
      delete ret._id;
      delete ret.__v;
      delete ret.createdAt;
      delete ret.updatedAt;
      return ret;
    }
  }
});

// Index for better query performance
statusCheckSchema.index({ id: 1 });
statusCheckSchema.index({ timestamp: -1 });
statusCheckSchema.index({ client_name: 1 });

// Virtual for formatted timestamp
statusCheckSchema.virtual('formattedTimestamp').get(function() {
  return this.timestamp.toISOString();
});

// Static method to find by custom id
statusCheckSchema.statics.findByCustomId = function(id) {
  return this.findOne({ id });
};

// Instance method to format response
statusCheckSchema.methods.toResponse = function() {
  return {
    id: this.id,
    client_name: this.client_name,
    timestamp: this.timestamp
  };
};

module.exports = mongoose.model('StatusCheck', statusCheckSchema);