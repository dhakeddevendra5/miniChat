import React, { useState, useEffect, useRef } from 'react';
import './App.css';
import axios from 'axios';
import io from 'socket.io-client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './components/ui/card';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { Badge } from './components/ui/badge';
import { Separator } from './components/ui/separator';
import { ScrollArea } from './components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { MessageCircle, Send, User, Headphones, Clock, CheckCircle, X, Shield, Users, Activity } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "http://localhost:5000";
const API = `${BACKEND_URL}/api`;
const WS_URL = BACKEND_URL.replace('https://', 'wss://').replace('http://', 'ws://');

function App() {
  const [currentView, setCurrentView] = useState('home'); // 'home', 'user-chat', 'agent-login', 'agent-dashboard'
  const [userMode, setUserMode] = useState(true); // true for user, false for agent
  
  // User states
  const [userId, setUserId] = useState('');
  const [sessionData, setSessionData] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  const [isLoading, setIsLoading] = useState(false);
  
  // Agent states
  const [agentId, setAgentId] = useState('');
  const [agentPassword, setAgentPassword] = useState('');
  const [agentData, setAgentData] = useState(null);
  const [agentSessions, setAgentSessions] = useState([]);
  const [selectedSession, setSelectedSession] = useState(null);
  const [agentStats, setAgentStats] = useState(null);
  useEffect(() => {
    scrollToBottom();
  }, [messages]);
  
  const wsRef = useRef(null);
  const messagesEndRef = useRef(null);

  // Auto-scroll to bottom when new messages arrive
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Auto-refresh agent sessions every 5 seconds when agent is logged in
  useEffect(() => {
    let interval;
    if (currentView === 'agent-dashboard' && agentData) {
      interval = setInterval(() => {
        loadAgentSessions();
      }, 5000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [currentView, agentData]);

  // Initialize Socket.io connection
const connectSocketIO = (clientId, isAgent = false, agentId = null) => {
  if (wsRef.current?.connected) {
    return;
  }

  const socket = io(BACKEND_URL, {
    transports: ['websocket', 'polling'],
    cors: {
      origin: window.location.origin,
      credentials: true
    }
  });

  socket.on('connect', () => {
    console.log('Socket.io connected');
    setIsConnected(true);
    setConnectionStatus('connected');

    // Register client with backend
    if (isAgent && agentId) {
      socket.emit('register_agent', { agent_id: agentId });
    } else {
      socket.emit('register_user', { user_id: clientId });
    }

    // Join session room if we have session data
    if (sessionData?.session_id) {
      socket.emit('join_session', { session_id: sessionData.session_id });
    }
  });

  socket.on('message', (data) => {
    console.log('Socket.io message received:', data);
    setMessages(prev => [...prev, data]);
  });

  socket.on('new_message', (data) => {
    console.log('New message received:', data);
    setMessages(prev => [...prev, data]);
  });

  socket.on('session_ended', (data) => {
    console.log('Session ended:', data);
    setConnectionStatus('session_ended');
    setIsConnected(false);
  });

  socket.on('agent_registered', (data) => {
    console.log('Agent registered:', data);
  });

  socket.on('pong', () => {
    console.log('Pong received from server');
  });

  socket.on('disconnect', (reason) => {
    console.log('Socket.io disconnected:', reason);
    setIsConnected(false);
    setConnectionStatus('disconnected');
  });

  socket.on('connect_error', (error) => {
    console.error('Socket.io connection error:', error);
    setConnectionStatus('error');
  });

  wsRef.current = socket;

  // Send periodic pings to keep connection alive
  const pingInterval = setInterval(() => {
    if (socket.connected) {
      socket.emit('ping');
    } else {
      clearInterval(pingInterval);
    }
  }, 30000);
};

  // User functions
  const startChatSession = async () => {
    if (!userId.trim()) {
      alert('Please enter your name');
      return;
    }

    setIsLoading(true);
    try {
      const response = await axios.post(
        `${API}/start-session`,
        { user_id: userId },
        {
          headers: {
            'Authorization': 'Bearer fake-jwt-token',
            'Content-Type': 'application/json'
          }
        }
      );

      const sessionInfo = response.data;
      setSessionData(sessionInfo);
      
      // Connect to WebSocket
      connectSocketIO(userId, false);
      
      // Fetch existing messages
      await loadMessages(sessionInfo.session_id);
      
      setCurrentView('user-chat');
      
    } catch (error) {
      console.error('Error starting chat session:', error);
      if (error.response?.status === 503) {
        alert('All agents are currently busy. Please try again later.');
      } else if (error.response?.status === 401) {
        alert('Authentication failed. Please try again.');
      } else {
        alert('Failed to start chat session. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const loadMessages = async (sessionId) => {
    try {
      const response = await axios.get(
        `${API}/messages/${sessionId}`,
        {
          headers: {
            'Authorization': 'Bearer fake-jwt-token'
          }
        }
      );
      setMessages(response.data);
    } catch (error) {
      console.error('Error loading messages:', error);
    }
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || (!sessionData && !selectedSession)) return;

    const messageContent = newMessage.trim();
    setNewMessage('');

    const currentSessionId = userMode ? sessionData?.session_id : selectedSession?.id;
    const senderId = userMode ? userId : agentId;
    const senderType = userMode ? 'user' : 'agent';

    try {
      await axios.post(
        `${API}/send-message`,
        {
          session_id: currentSessionId,
          sender_id: senderId,
          sender_type: senderType,
          content: messageContent
        },
        {
          headers: {
            'Authorization': 'Bearer agent-token',
            'Content-Type': 'application/json'
          }
        }
      );

      // If agent sent message, refresh the session list
      if (!userMode) {
        loadAgentSessions();
      }
    } catch (error) {
      console.error('Error sending message:', error);
      alert('Failed to send message. Please try again.');
      setNewMessage(messageContent); // Restore message on error
    }
  };

  const endSession = async () => {
    const currentSessionId = userMode ? sessionData?.session_id : selectedSession?.id;
    if (!currentSessionId) return;

    try {
      await axios.post(
        `${API}/end-session/${currentSessionId}`,
        {},
        {
          headers: {
            'Authorization': 'Bearer agent-token'
          }
        }
      );
      
      // Close WebSocket
      if (wsRef.current) {
        wsRef.current.disconnect();
      }
      
      if (userMode) {
        // Reset user state
        setCurrentView('home');
        setSessionData(null);
        setMessages([]);
        setUserId('');
      } else {
        // Reset agent session state
        setSelectedSession(null);
        setMessages([]);
        loadAgentSessions();
      }
      
      setIsConnected(false);
      setConnectionStatus('disconnected');
      
    } catch (error) {
      console.error('Error ending session:', error);
    }
  };

  // Agent functions
  const agentLogin = async () => {
    if (!agentId.trim() || !agentPassword.trim()) {
      alert('Please enter agent ID and password');
      return;
    }

    setIsLoading(true);
    try {
      const response = await axios.post(
        `${API}/agent/login`,
        { 
          agent_id: agentId,
          password: agentPassword 
        },
        {
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );

      const loginData = response.data;
      setAgentData(loginData);
      
      // Connect to WebSocket as agent
      connectSocketIO(`agent_${agentId}`, true, agentId);
      
      // Load agent sessions and stats
      await loadAgentSessions();
      await loadAgentStats();
      
      setCurrentView('agent-dashboard');
      
    } catch (error) {
      console.error('Error logging in agent:', error);
      if (error.response?.status === 401) {
        alert('Invalid agent credentials. Please try again.');
      } else {
        alert('Failed to login. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const loadAgentSessions = async () => {
    if (!agentData?.agent_id) return;

    try {
      const response = await axios.get(
        `${API}/agent/${agentData.agent_id}/sessions`,
        {
          headers: {
            'Authorization': 'Bearer agent-token'
          }
        }
      );
      console.log('Agent sessions loaded:', response.data);
      setAgentSessions(response.data);
    } catch (error) {
      console.error('Error loading agent sessions:', error);
    }
  };

  const loadAgentStats = async () => {
    try {
      const response = await axios.get(
        `${API}/agent/stats`,
        {
          headers: {
            'Authorization': 'Bearer agent-token'
          }
        }
      );
      setAgentStats(response.data);
    } catch (error) {
      console.error('Error loading agent stats:', error);
    }
  };

  const selectSession = async (session) => {
    setSelectedSession(session);
    await loadMessages(session.id);
  };

  const agentLogout = () => {
    if (wsRef.current) {
      wsRef.current.disconnect();
    }
    
    setAgentData(null);
    setAgentSessions([]);
    setSelectedSession(null);
    setMessages([]);
    setAgentId('');
    setAgentPassword('');
    setCurrentView('home');
    setIsConnected(false);
    setConnectionStatus('disconnected');
  };

  // Handle Enter key in message input
  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  // Format timestamp
  const formatTime = (timestamp) => {
    return new Date(timestamp).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  // Connection status component
  const ConnectionStatus = () => {
    const getStatusColor = () => {
      switch (connectionStatus) {
        case 'connected': return 'bg-emerald-500';
        case 'connecting': return 'bg-amber-500';
        case 'error': return 'bg-red-500';
        case 'session_ended': return 'bg-gray-500';
        default: return 'bg-gray-400';
      }
    };

    const getStatusText = () => {
      switch (connectionStatus) {
        case 'connected': return 'Connected';
        case 'connecting': return 'Connecting...';
        case 'error': return 'Connection Error';
        case 'session_ended': return 'Session Ended';
        default: return 'Disconnected';
      }
    };

    return (
      <div className="flex items-center gap-2">
        <div className={`w-2 h-2 rounded-full ${getStatusColor()}`}></div>
        <span className="text-sm text-gray-600">{getStatusText()}</span>
      </div>
    );
  };

  // Home page with user/agent selection
  if (currentView === 'home') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center p-4">
        <Card className="w-full max-w-md shadow-xl border-0 bg-white/80 backdrop-blur-sm">
          <CardHeader className="text-center space-y-4">
            <div className="mx-auto w-16 h-16 bg-blue-600 rounded-full flex items-center justify-center">
              <MessageCircle className="w-8 h-8 text-white" />
            </div>
            <div>
              <CardTitle className="text-2xl font-bold text-gray-900">
                Chat Support System
              </CardTitle>
              <CardDescription className="text-gray-600 mt-2">
                Choose your access type
              </CardDescription>
            </div>
          </CardHeader>
          
          <CardContent className="space-y-4">
            <Tabs value={userMode ? "user" : "agent"} onValueChange={(value) => setUserMode(value === "user")}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="user" className="flex items-center gap-2">
                  <User className="w-4 h-4" />
                  User
                </TabsTrigger>
                <TabsTrigger value="agent" className="flex items-center gap-2">
                  <Shield className="w-4 h-4" />
                  Agent
                </TabsTrigger>
              </TabsList>
              
              <TabsContent value="user" className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="userId" className="text-sm font-medium text-gray-700">
                    Your Name
                  </label>
                  <Input
                    id="userId"
                    type="text"
                    placeholder="Enter your name..."
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && startChatSession()}
                    className="border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                  />
                </div>
                
                <Button 
                  onClick={startChatSession}
                  disabled={isLoading || !userId.trim()}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5"
                >
                  {isLoading ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      Starting Chat...
                    </div>
                  ) : (
                    'Start Chat'
                  )}
                </Button>
                
                <div className="text-center">
                  <p className="text-xs text-gray-500">
                    Average response time: under 2 minutes
                  </p>
                </div>
              </TabsContent>
              
              <TabsContent value="agent" className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="agentId" className="text-sm font-medium text-gray-700">
                    Agent ID
                  </label>
                  <Input
                    id="agentId"
                    type="text"
                    placeholder="Enter agent ID..."
                    value={agentId}
                    onChange={(e) => setAgentId(e.target.value)}
                    className="border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                  />
                </div>
                
                <div className="space-y-2">
                  <label htmlFor="agentPassword" className="text-sm font-medium text-gray-700">
                    Password
                  </label>
                  <Input
                    id="agentPassword"
                    type="password"
                    placeholder="Enter password..."
                    value={agentPassword}
                    onChange={(e) => setAgentPassword(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && agentLogin()}
                    className="border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                  />
                </div>
                
                <Button 
                  onClick={agentLogin}
                  disabled={isLoading || !agentId.trim() || !agentPassword.trim()}
                  className="w-full bg-green-600 hover:bg-green-700 text-white font-medium py-2.5"
                >
                  {isLoading ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      Logging in...
                    </div>
                  ) : (
                    'Login as Agent'
                  )}
                </Button>
                
                <div className="text-center">
                  <p className="text-xs text-gray-500">
                    Agent credentials: agent_1/agent123, agent_2/agent123, agent_3/agent123
                  </p>
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Agent Dashboard
  if (currentView === 'agent-dashboard') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
        <div className="max-w-7xl mx-auto p-4">
          
          {/* Agent Header */}
          <Card className="mb-4 border-0 shadow-sm bg-white/80 backdrop-blur-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-green-600 rounded-full flex items-center justify-center">
                    <Shield className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-gray-900">
                      {agentData?.agent_name} Dashboard
                    </h2>
                    <ConnectionStatus />
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs">
                    ID: {agentData?.agent_id}
                  </Badge>
                  <Button
                    onClick={agentLogout}
                    variant="outline"
                    size="sm"
                    className="text-red-600 border-red-300 hover:bg-red-50"
                  >
                    <X className="w-4 h-4 mr-1" />
                    Logout
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 h-[calc(100vh-200px)]">
            
            {/* Sessions List */}
            <Card className="border-0 shadow-sm bg-white/80 backdrop-blur-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Users className="w-5 h-5" />
                  Active Sessions ({agentSessions.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <ScrollArea className="h-[500px]">
                  <div className="p-4 space-y-2">
                    {agentSessions.map((session) => (
                      <div
                        key={session.id}
                        onClick={() => selectSession(session)}
                        className={`p-3 rounded-lg border cursor-pointer transition-all ${
                          selectedSession?.id === session.id
                            ? 'bg-blue-50 border-blue-300'
                            : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <User className="w-4 h-4 text-gray-500" />
                            <span className="font-medium text-sm">{session.user_id}</span>
                          </div>
                          <Badge variant="secondary" className="text-xs">
                            {formatTime(session.created_at)}
                          </Badge>
                        </div>
                        {session.latest_message && (
                          <p className="text-xs text-gray-600 mt-1 truncate">
                            {session.latest_message.content}
                          </p>
                        )}
                      </div>
                    ))}
                    
                    {agentSessions.length === 0 && (
                      <div className="text-center py-8 text-gray-500">
                        <Users className="w-8 h-8 mx-auto mb-2 opacity-50" />
                        <p className="text-sm">No active sessions</p>
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>

            {/* Chat Interface */}
            <Card className="lg:col-span-2 border-0 shadow-sm bg-white/80 backdrop-blur-sm flex flex-col">
              {selectedSession ? (
                <>
                  <CardHeader className="pb-3 border-b">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <User className="w-5 h-5 text-blue-600" />
                        <div>
                          <CardTitle className="text-lg">{selectedSession.user_id}</CardTitle>
                          <p className="text-sm text-gray-600">
                            Session started: {formatTime(selectedSession.created_at)}
                          </p>
                        </div>
                      </div>
                      <Button
                        onClick={endSession}
                        variant="outline"
                        size="sm"
                        className="text-red-600 border-red-300 hover:bg-red-50"
                      >
                        End Session
                      </Button>
                    </div>
                  </CardHeader>
                  
                  <CardContent className="flex-1 p-0 flex flex-col">
                    <ScrollArea className="flex-1 p-4">
                      <div className="space-y-4">
                        {messages.map((message) => (
                          <div
                            key={message.id}
                            className={`flex ${message.sender_type === 'agent' ? 'justify-end' : 'justify-start'}`}
                          >
                            <div
                              className={`max-w-xs lg:max-w-md px-4 py-2 rounded-2xl ${
                                message.sender_type === 'agent'
                                  ? 'bg-green-600 text-white'
                                  : 'bg-gray-100 text-gray-900'
                              }`}
                            >
                              <div className="flex items-start gap-2">
                                {message.sender_type === 'user' && (
                                  <User className="w-4 h-4 mt-0.5 text-gray-500" />
                                )}
                                {message.sender_type === 'agent' && (
                                  <Shield className="w-4 h-4 mt-0.5 text-green-200" />
                                )}
                                <div className="flex-1">
                                  <p className="text-sm">{message.content}</p>
                                  <p className={`text-xs mt-1 ${
                                    message.sender_type === 'agent' 
                                      ? 'text-green-200' 
                                      : 'text-gray-500'
                                  }`}>
                                    {formatTime(message.timestamp)}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                        <div ref={messagesEndRef} />
                      </div>
                    </ScrollArea>
                    
                    {/* Message Input */}
                    <div className="p-4 border-t bg-gray-50/50">
                      <div className="flex gap-2">
                        <Input
                          type="text"
                          placeholder="Type your reply..."
                          value={newMessage}
                          onChange={(e) => setNewMessage(e.target.value)}
                          onKeyPress={handleKeyPress}
                          disabled={!isConnected}
                          className="flex-1 border-gray-300 focus:border-green-500 focus:ring-green-500"
                        />
                        <Button
                          onClick={sendMessage}
                          disabled={!newMessage.trim() || !isConnected}
                          className="bg-green-600 hover:bg-green-700 text-white px-4"
                        >
                          <Send className="w-4 h-4" />
                        </Button>
                      </div>
                      
                      {!isConnected && (
                        <p className="text-xs text-red-600 mt-2">
                          Connection lost. Messages cannot be sent.
                        </p>
                      )}
                    </div>
                  </CardContent>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-gray-500">
                  <div className="text-center">
                    <MessageCircle className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>Select a session to start chatting</p>
                  </div>
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>
    );
  }

  // User Chat Interface (existing code)
  if (currentView === 'user-chat') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
        <div className="max-w-4xl mx-auto p-4 h-screen flex flex-col">
          
          {/* Header */}
          <Card className="mb-4 border-0 shadow-sm bg-white/80 backdrop-blur-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center">
                    <Headphones className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-gray-900">
                      {sessionData?.agent_name || 'Support Agent'}
                    </h2>
                    <ConnectionStatus />
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs">
                    Session: {sessionData?.session_id?.slice(0, 8)}...
                  </Badge>
                  <Button
                    onClick={endSession}
                    variant="outline"
                    size="sm"
                    className="text-red-600 border-red-300 hover:bg-red-50"
                  >
                    <X className="w-4 h-4 mr-1" />
                    End Chat
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Messages */}
          <Card className="flex-1 border-0 shadow-sm bg-white/80 backdrop-blur-sm flex flex-col">
            <CardContent className="p-0 flex-1 flex flex-col">
              <ScrollArea className="flex-1 p-4">
                <div className="space-y-4">
                  {sessionData && (
                    <div className="text-center">
                      <Badge variant="secondary" className="text-xs px-3 py-1">
                        <Clock className="w-3 h-3 mr-1" />
                        Chat started at {new Date().toLocaleTimeString()}
                      </Badge>
                      <p className="text-sm text-gray-600 mt-2">
                        {sessionData.message}
                      </p>
                    </div>
                  )}
                  
                  <Separator />
                  
                  {messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${message.sender_type === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-xs lg:max-w-md px-4 py-2 rounded-2xl ${
                          message.sender_type === 'user'
                            ? 'bg-blue-600 text-white'
                            : 'bg-gray-100 text-gray-900'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {message.sender_type === 'agent' && (
                            <Headphones className="w-4 h-4 mt-0.5 text-gray-500" />
                          )}
                          {message.sender_type === 'user' && (
                            <User className="w-4 h-4 mt-0.5 text-blue-200" />
                          )}
                          <div className="flex-1">
                            <p className="text-sm">{message.content}</p>
                            <p className={`text-xs mt-1 ${
                              message.sender_type === 'user' 
                                ? 'text-blue-200' 
                                : 'text-gray-500'
                            }`}>
                              {formatTime(message.timestamp)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  <div ref={messagesEndRef} />
                </div>
              </ScrollArea>
              
              {/* Message Input */}
              <div className="p-4 border-t bg-gray-50/50">
                <div className="flex gap-2">
                  <Input
                    type="text"
                    placeholder="Type your message..."
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyPress={handleKeyPress}
                    disabled={!isConnected}
                    className="flex-1 border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                  />
                  <Button
                    onClick={sendMessage}
                    disabled={!newMessage.trim() || !isConnected}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-4"
                  >
                    <Send className="w-4 h-4" />
                  </Button>
                </div>
                
                {!isConnected && (
                  <p className="text-xs text-red-600 mt-2">
                    Connection lost. Messages cannot be sent.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return null;
}

export default App;