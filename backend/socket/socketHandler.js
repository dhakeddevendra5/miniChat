const logger = require('../utils/logger');

class SocketHandler {
  constructor(io) {
    this.io = io;
    this.connectedClients = new Map();
    this.userSockets = new Map(); // user_id -> socket
    this.agentSockets = new Map(); // agent_id -> socket
  }

  // Initialize socket handlers
  init() {
    this.io.on('connection', (socket) => {
      logger.info(`Client connected: ${socket.id}`);
      
      // Store client info
      this.connectedClients.set(socket.id, {
        id: socket.id,
        connectedAt: new Date(),
        lastActivity: new Date(),
        type: 'unknown'
      });

      // Handle client events
      this.setupClientHandlers(socket);

      // Handle disconnection
      socket.on('disconnect', (reason) => {
        logger.info(`Client disconnected: ${socket.id}, reason: ${reason}`);
        this.handleDisconnection(socket);
      });
    });

    // Clean up old connections periodically
    setInterval(() => {
      this.cleanupOldConnections();
    }, 60000); // Every minute
  }

  // Setup handlers for client events
  setupClientHandlers(socket) {
    // Register user
    socket.on('register_user', (data) => {
      const { user_id } = data;
      if (user_id) {
        this.userSockets.set(user_id, socket);
        const client = this.connectedClients.get(socket.id);
        if (client) {
          client.user_id = user_id;
          client.type = 'user';
        }
        logger.info(`User registered: ${user_id} with socket: ${socket.id}`);
      }
    });

    // Register agent
    socket.on('register_agent', (data) => {
      const { agent_id } = data;
      if (agent_id) {
        this.agentSockets.set(agent_id, socket);
        const client = this.connectedClients.get(socket.id);
        if (client) {
          client.agent_id = agent_id;
          client.type = 'agent';
        }
        logger.info(`Agent registered: ${agent_id} with socket: ${socket.id}`);
        socket.emit('agent_registered', { agent_id });
      }
    });

    // Handle messages
    socket.on('message', (data) => {
      logger.info(`Message received from ${socket.id}:`, data);
      this.broadcastMessage('message', data);
    });

    // Client heartbeat
    socket.on('ping', () => {
      if (this.connectedClients.has(socket.id)) {
        this.connectedClients.get(socket.id).lastActivity = new Date();
      }
      socket.emit('pong');
    });

    // Join/leave rooms for targeted messaging
    socket.on('join_session', (data) => {
      const { session_id } = data;
      if (session_id) {
        socket.join(`session_${session_id}`);
        logger.info(`Client ${socket.id} joined session: ${session_id}`);
      }
    });

    socket.on('leave_session', (data) => {
      const { session_id } = data;
      if (session_id) {
        socket.leave(`session_${session_id}`);
        logger.info(`Client ${socket.id} left session: ${session_id}`);
      }
    });

    // Error handling
    socket.on('error', (error) => {
      logger.error(`Socket error from ${socket.id}:`, error);
    });
  }

  // Handle client disconnection
  handleDisconnection(socket) {
    const client = this.connectedClients.get(socket.id);
    
    if (client) {
      if (client.type === 'user' && client.user_id) {
        this.userSockets.delete(client.user_id);
        logger.info(`User disconnected: ${client.user_id}`);
      } else if (client.type === 'agent' && client.agent_id) {
        this.agentSockets.delete(client.agent_id);
        logger.info(`Agent disconnected: ${client.agent_id}`);
      }
    }
    
    this.connectedClients.delete(socket.id);
  }

  // Broadcast message to specific session
  broadcastToSession(session_id, event, data) {
    logger.info(`Broadcasting ${event} to session ${session_id}`);
    this.io.to(`session_${session_id}`).emit(event, {
      ...data,
      timestamp: new Date()
    });
  }

  // Broadcast message to specific user
  sendToUser(user_id, event, data) {
    const userSocket = this.userSockets.get(user_id);
    if (userSocket) {
      logger.info(`Sending ${event} to user ${user_id}`);
      userSocket.emit(event, {
        ...data,
        timestamp: new Date()
      });
      return true;
    }
    return false;
  }

  // Broadcast message to specific agent
  sendToAgent(agent_id, event, data) {
    const agentSocket = this.agentSockets.get(agent_id);
    if (agentSocket) {
      logger.info(`Sending ${event} to agent ${agent_id}`);
      agentSocket.emit(event, {
        ...data,
        timestamp: new Date()
      });
      return true;
    }
    return false;
  }

  // Broadcast message to all agents
  broadcastToAgents(event, data) {
    logger.info(`Broadcasting ${event} to all agents`);
    for (const [agent_id, socket] of this.agentSockets) {
      socket.emit(event, {
        ...data,
        timestamp: new Date()
      });
    }
  }

  // General broadcast message
  broadcastMessage(event, data) {
    logger.info(`Broadcasting ${event} to all clients`);
    this.io.emit(event, {
      ...data,
      timestamp: new Date()
    });
  }

  // Clean up old connections
  cleanupOldConnections() {
    const cutoff = new Date(Date.now() - 5 * 60 * 1000); // 5 minutes ago
    let cleaned = 0;

    for (const [socketId, client] of this.connectedClients) {
      if (client.lastActivity < cutoff) {
        this.connectedClients.delete(socketId);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      logger.info(`Cleaned up ${cleaned} old socket connections`);
    }
  }

  // Get connection statistics
  getConnectionStats() {
    const stats = {
      total_connections: this.connectedClients.size,
      user_connections: this.userSockets.size,
      agent_connections: this.agentSockets.size,
      unknown_connections: this.connectedClients.size - this.userSockets.size - this.agentSockets.size
    };

    return stats;
  }

  // Get connected clients info
  getConnectedClients() {
    return Array.from(this.connectedClients.values());
  }

  // Get connected users
  getConnectedUsers() {
    return Array.from(this.userSockets.keys());
  }

  // Get connected agents
  getConnectedAgents() {
    return Array.from(this.agentSockets.keys());
  }
}

module.exports = SocketHandler;