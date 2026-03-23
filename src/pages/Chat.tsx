import React, { useEffect, useState, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { io, Socket } from 'socket.io-client';
import { Send, MessageSquare, User as UserIcon, X } from 'lucide-react';

export const Chat = () => {
  const { user, token } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const roomId = searchParams.get('room');
  const otherUserId = searchParams.get('owner');
  
  const [messages, setMessages] = useState<any[]>([]);
  const [conversations, setConversations] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [socket, setSocket] = useState<Socket | null>(null);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [showSidebar, setShowSidebar] = useState(true);

  // Fetch conversations
  useEffect(() => {
    if (!user) return;
    const fetchConversations = async () => {
      try {
        const res = await fetch('/api/conversations', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (Array.isArray(data)) {
          setConversations(data);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoadingConversations(false);
      }
    };
    fetchConversations();
  }, [user, token, roomId]); // Refresh when room changes too

  useEffect(() => {
    if (!user || !roomId) return;
    
    // On mobile, hide sidebar when a room is selected
    if (window.innerWidth < 768) {
      setShowSidebar(false);
    }

    // Fetch previous messages
    const fetchMessages = async () => {
      try {
        const url = new URL(`/api/messages/${roomId}`, window.location.origin);
        if (otherUserId) url.searchParams.append('otherUserId', otherUserId);
        
        const res = await fetch(url.toString(), {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (Array.isArray(data)) {
          setMessages(data);
        } else {
          setMessages([]);
        }
      } catch (e) {
        console.error(e);
      }
    };

    fetchMessages();

    // Setup Socket.io
    const socketUrl = window.location.origin;
    const newSocket = io(socketUrl, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      timeout: 10000,
      autoConnect: true,
    });

    newSocket.on('connect', () => {
      console.log('Connected to chat server');
      // Join private room
      if (otherUserId) {
        newSocket.emit('join_room', { 
          roomId: parseInt(roomId), 
          userId: user.id, 
          otherUserId: parseInt(otherUserId) 
        });
      } else {
        // Fallback or wait for owner info
        newSocket.emit('join_room', roomId);
      }
    });

    newSocket.on('connect_error', (err) => {
      console.error('Socket connection error:', err.message);
    });

    newSocket.on('error', (err) => {
      console.error('Socket error:', err);
    });

    newSocket.on('receive_message', (msg) => {
      // Only add if it belongs to this specific conversation
      const isRelevant = 
        msg.room_id === parseInt(roomId) && 
        ((msg.sender_id === user.id && msg.receiver_id === parseInt(otherUserId || '0')) || 
         (msg.sender_id === parseInt(otherUserId || '0') && msg.receiver_id === user.id));
      
      if (isRelevant) {
        setMessages((prev) => [...prev, msg]);
      }
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [roomId, otherUserId, user, token]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !socket || !user || !roomId || !otherUserId) return;

    const messageData = {
      sender_id: user.id,
      receiver_id: parseInt(otherUserId),
      room_id: parseInt(roomId),
      content: newMessage,
    };

    socket.emit('send_message', messageData);
    setNewMessage('');
  };

  if (!user) return <div className="p-8 text-center">Please login to access chat.</div>;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 h-[calc(100vh-4rem)] sm:h-[calc(100vh-8rem)]">
      <div className="bg-white shadow sm:rounded-lg h-full flex overflow-hidden relative">
        {/* Sidebar - Conversations List */}
        <div className={`${showSidebar ? 'flex' : 'hidden'} md:flex w-full md:w-1/3 border-r border-gray-200 flex-col bg-gray-50 absolute inset-0 z-10 md:relative`}>
          <div className="p-4 border-b border-gray-200 bg-white flex justify-between items-center">
            <h3 className="text-lg font-medium text-gray-900 flex items-center">
              <MessageSquare className="h-5 w-5 mr-2 text-indigo-600" />
              Conversations
            </h3>
            {/* Close sidebar on mobile if a room is selected */}
            {roomId && (
              <button onClick={() => setShowSidebar(false)} className="md:hidden text-gray-500">
                <X className="h-6 w-6" />
              </button>
            )}
          </div>
          <div className="flex-1 overflow-y-auto">
            {loadingConversations ? (
              <div className="p-4 text-center text-gray-500">Loading...</div>
            ) : conversations.length === 0 ? (
              <div className="p-4 text-center text-gray-500">No conversations yet.</div>
            ) : (
              <ul className="divide-y divide-gray-200">
                {conversations.map((conv, idx) => {
                  const isActive = roomId === conv.room_id.toString() && otherUserId === conv.other_user_id.toString();
                  return (
                    <li key={idx}>
                      <button
                        onClick={() => {
                          setSearchParams({ room: conv.room_id.toString(), owner: conv.other_user_id.toString() });
                          if (window.innerWidth < 768) setShowSidebar(false);
                        }}
                        className={`w-full text-left px-4 py-4 hover:bg-indigo-50 transition-colors ${isActive ? 'bg-indigo-100 border-l-4 border-indigo-600' : ''}`}
                      >
                        <div className="flex items-center">
                          <div className="flex-shrink-0">
                            <div className="h-10 w-10 rounded-full bg-indigo-200 flex items-center justify-center">
                              <UserIcon className="h-6 w-6 text-indigo-600" />
                            </div>
                          </div>
                          <div className="ml-3 overflow-hidden">
                            <p className="text-sm font-medium text-gray-900 truncate">{conv.other_user_name}</p>
                            <p className="text-xs text-gray-500 truncate">{conv.room_title}</p>
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Chat Area */}
        <div className={`${!showSidebar ? 'flex' : 'hidden'} md:flex flex-1 flex-col bg-white w-full`}>
          {roomId && otherUserId ? (
            <>
              <div className="px-4 py-3 sm:py-4 border-b border-gray-200 bg-indigo-50 flex justify-between items-center">
                <div className="flex items-center">
                  <button onClick={() => setShowSidebar(true)} className="md:hidden mr-3 text-indigo-600">
                    <MessageSquare className="h-6 w-6" />
                  </button>
                  <div>
                    <h3 className="text-base sm:text-lg leading-6 font-medium text-indigo-900 truncate max-w-[150px] sm:max-w-none">
                      {conversations.find(c => c.room_id.toString() === roomId && c.other_user_id.toString() === otherUserId)?.other_user_name || 'Chat'}
                    </h3>
                    <p className="text-[10px] sm:text-xs text-indigo-600">Regarding Room #{roomId}</p>
                  </div>
                </div>
                <Link to={`/rooms/${roomId}`} className="text-xs sm:text-sm text-indigo-600 hover:underline">View Room</Link>
              </div>
              
              <div className="flex-1 p-4 overflow-y-auto bg-gray-50">
                <div className="space-y-4">
                  {messages.map((msg, idx) => {
                    const isMe = msg.sender_id === user.id;
                    return (
                      <div key={idx} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg shadow ${isMe ? 'bg-indigo-600 text-white' : 'bg-white text-gray-900'}`}>
                          <p className="text-sm">{msg.content}</p>
                          <p className={`text-[10px] mt-1 ${isMe ? 'text-indigo-200' : 'text-gray-400'}`}>
                            {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              </div>

              <div className="px-4 py-4 border-t border-gray-200">
                <form onSubmit={handleSendMessage} className="flex space-x-3">
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Type your message..."
                    className="flex-1 focus:ring-indigo-500 focus:border-indigo-500 block w-full shadow-sm sm:text-sm border-gray-300 rounded-md border p-2"
                  />
                  <button
                    type="submit"
                    disabled={!newMessage.trim()}
                    className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4 mr-2" />
                    Send
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-center items-center justify-center text-gray-500 flex-col p-8">
              <MessageSquare className="h-16 w-16 text-gray-200 mb-4" />
              <p className="text-xl font-medium">Select a conversation to start chatting</p>
              <p className="mt-2">Or browse rooms to contact an owner</p>
              <Link to="/rooms" className="mt-4 text-indigo-600 hover:underline font-medium">Browse Rooms</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
