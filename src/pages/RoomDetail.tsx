import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MapPin, IndianRupee, Home as HomeIcon, AlertTriangle, Heart, MessageCircle, User, Phone, Trash2, X } from 'lucide-react';

// Fix Leaflet icon issue
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

export const RoomDetail = () => {
  const { id } = useParams();
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const [room, setRoom] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isFavorite, setIsFavorite] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [message, setMessage] = useState<{ text: string, type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    if (user && room) {
      console.log('RoomDetail Auth Check:', {
        userId: user.id,
        userIdType: typeof user.id,
        roomOwnerId: room.owner_id,
        roomOwnerIdType: typeof room.owner_id,
        userRole: user.role,
        isOwner: Number(user.id) === Number(room.owner_id),
        isAdmin: user.role === 'admin',
        canDelete: Number(user.id) === Number(room.owner_id) || user.role === 'admin'
      });
    }
  }, [user, room]);

  useEffect(() => {
    const fetchRoom = async () => {
      try {
        const res = await fetch(`/api/rooms/${id}`);
        const data = await res.json();
        setRoom(data);

        // Check if favorite
        if (token) {
          const favRes = await fetch('/api/favorites', {
            headers: { Authorization: `Bearer ${token}` },
          });
          const favData = await favRes.json();
          if (Array.isArray(favData) && favData.some((f: any) => f.id === parseInt(id || '0'))) {
            setIsFavorite(true);
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };

    fetchRoom();
  }, [id, token]);

  const handleDelete = async () => {
    setDeleting(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/rooms/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        setMessage({ text: 'Listing deleted successfully', type: 'success' });
        setTimeout(() => navigate('/dashboard'), 2000);
      } else {
        const data = await res.json();
        setMessage({ text: data.error || 'Failed to delete listing', type: 'error' });
        setDeleting(false);
      }
    } catch (e) {
      console.error(e);
      setMessage({ text: 'An error occurred while deleting the listing', type: 'error' });
      setDeleting(false);
    }
  };

  const toggleFavorite = async () => {
    if (!token) return alert('Please login to favorite rooms');
    
    try {
      if (isFavorite) {
        await fetch(`/api/favorites/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        setIsFavorite(false);
      } else {
        await fetch('/api/favorites', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ roomId: id }),
        });
        setIsFavorite(true);
      }
    } catch (e) {
      console.error(e);
    }
  };

  if (loading) return <div className="text-center py-12">Loading room details...</div>;
  if (!room) return <div className="text-center py-12">Room not found.</div>;

  let images = [];
  try {
    images = JSON.parse(room.images || '[]');
  } catch (e) {
    console.error("Failed to parse images", e);
  }
  const mainImage = images[0] || 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?ixlib=rb-1.2.1&auto=format&fit=crop&w=1950&q=80';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="bg-white shadow overflow-hidden sm:rounded-lg">
        {/* Image Gallery */}
        <div className="relative h-96">
          <img src={mainImage} alt={room.title} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          <button
            onClick={toggleFavorite}
            className="absolute top-4 right-4 p-2 bg-white rounded-full shadow-md hover:bg-gray-100"
          >
            <Heart className={`h-6 w-6 ${isFavorite ? 'text-red-500 fill-current' : 'text-gray-400'}`} />
          </button>
        </div>

        {/* Content */}
        <div className="px-4 py-5 sm:px-6">
          {message && (
            <div className={`mb-4 p-4 rounded-md ${message.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
              {message.text}
            </div>
          )}
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">{room.title}</h1>
              <p className="mt-1 max-w-2xl text-sm text-gray-500 flex items-center">
                <MapPin className="h-4 w-4 mr-1" /> {room.location}
              </p>
            </div>
            <div className="text-right">
              <span className="text-3xl font-bold text-indigo-600">₹{room.price}</span>
              <span className="text-gray-500">/month</span>
            </div>
          </div>

          {room.is_fraud_suspected === 1 && (
            <div className="mt-4 bg-red-50 border-l-4 border-red-400 p-4">
              <div className="flex">
                <div className="flex-shrink-0">
                  <AlertTriangle className="h-5 w-5 text-red-400" aria-hidden="true" />
                </div>
                <div className="ml-3">
                  <h3 className="text-sm font-medium text-red-800">AI Fraud Warning</h3>
                  <div className="mt-2 text-sm text-red-700">
                    <p>{room.fraud_reason || 'This listing has been flagged as potentially suspicious by our AI system. Please proceed with caution.'}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="mt-6 border-t border-gray-200 pt-6">
            <dl className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2">
              <div className="sm:col-span-1">
                <dt className="text-sm font-medium text-gray-500 flex items-center">
                  <HomeIcon className="h-5 w-5 mr-2 text-gray-400" /> Room Type
                </dt>
                <dd className="mt-1 text-sm text-gray-900">{room.type}</dd>
              </div>
              <div className="sm:col-span-1">
                <dt className="text-sm font-medium text-gray-500 flex items-center">
                  <IndianRupee className="h-5 w-5 mr-2 text-gray-400" /> Price
                </dt>
                <dd className="mt-1 text-sm text-gray-900">₹{room.price} per month</dd>
              </div>
              <div className="sm:col-span-1">
                <dt className="text-sm font-medium text-gray-500 flex items-center">
                  <User className="h-5 w-5 mr-2 text-gray-400" /> Posted By
                </dt>
                <dd className="mt-1 text-sm text-gray-900">{room.owner_name}</dd>
              </div>
              <div className="sm:col-span-1">
                <dt className="text-sm font-medium text-gray-500 flex items-center">
                  <Phone className="h-5 w-5 mr-2 text-gray-400" /> Phone Number
                </dt>
                <dd className="mt-1 text-sm text-gray-900">
                  {room.phone ? (
                    <a href={`tel:${room.phone}`} className="text-indigo-600 hover:text-indigo-500">
                      {room.phone}
                    </a>
                  ) : (
                    'Not provided'
                  )}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-gray-500">Description</dt>
                <dd className="mt-1 text-sm text-gray-900 whitespace-pre-wrap">{room.description}</dd>
              </div>
            </dl>
          </div>

          {/* Map */}
          {room.lat && room.lng && (
            <div className="mt-8">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Location</h3>
              <div className="h-64 w-full rounded-lg overflow-hidden shadow-inner border border-gray-200">
                <MapContainer center={[room.lat, room.lng]} zoom={13} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <Marker position={[room.lat, room.lng]}>
                    <Popup>
                      <div className="font-semibold">Home Location</div>
                      <div>{room.title}</div>
                    </Popup>
                  </Marker>
                </MapContainer>
              </div>
            </div>
          )}

          {/* Contact Action */}
          <div className="mt-8 flex flex-col sm:flex-row justify-center gap-4">
            {user ? (
              <>
                {(Number(user.id) === Number(room.owner_id) || user.role === 'admin') ? (
                  <button
                    onClick={() => setShowDeleteModal(true)}
                    disabled={deleting}
                    className="inline-flex items-center justify-center px-8 py-4 border border-transparent text-lg font-medium rounded-md shadow-lg text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 w-full sm:w-auto transition-all transform hover:scale-105 disabled:opacity-50"
                  >
                    <Trash2 className="h-6 w-6 mr-2" />
                    {deleting ? 'Deleting...' : 'Delete Listing'}
                  </button>
                ) : (
                  <>
                    <Link
                      to={`/chat?room=${room.id}&owner=${room.owner_id}`}
                      className="inline-flex items-center justify-center px-8 py-4 border border-transparent text-lg font-medium rounded-md shadow-lg text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 w-full sm:w-auto transition-all transform hover:scale-105"
                    >
                      <MessageCircle className="h-6 w-6 mr-2" />
                      Chat with Owner
                    </Link>
                    {room.phone && (
                      <a
                        href={`tel:${room.phone}`}
                        className="inline-flex items-center justify-center px-8 py-4 border border-transparent text-lg font-medium rounded-md shadow-lg text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 w-full sm:w-auto transition-all transform hover:scale-105"
                      >
                        <Phone className="h-6 w-6 mr-2" />
                        Call Owner Directly
                      </a>
                    )}
                  </>
                )}
              </>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center justify-center px-6 py-3 border border-transparent text-base font-medium rounded-md shadow-sm text-indigo-700 bg-indigo-100 hover:bg-indigo-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 w-full sm:w-auto"
              >
                Login to Contact Owner
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Delete Confirmation Sheet */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 overflow-hidden">
            {/* Background overlay */}
            <div 
              className="absolute inset-0 bg-gray-500 bg-opacity-75 transition-opacity" 
              aria-hidden="true" 
              onClick={() => setShowDeleteModal(false)}
            ></div>

            <div className="fixed inset-y-0 right-0 pl-10 max-w-full flex sm:pl-16">
              <div className="w-screen max-w-md">
                <div className="h-full flex flex-col bg-white shadow-2xl overflow-y-scroll">
                  <div className="py-6 px-4 bg-red-600 sm:px-6">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-medium text-white" id="slide-over-title">
                        Confirm Deletion
                      </h2>
                      <div className="ml-3 h-7 flex items-center">
                        <button
                          type="button"
                          className="bg-red-600 rounded-md text-red-200 hover:text-white focus:outline-none focus:ring-2 focus:ring-white"
                          onClick={() => setShowDeleteModal(false)}
                        >
                          <span className="sr-only">Close panel</span>
                          <X className="h-6 w-6" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-1">
                      <p className="text-sm text-red-100">
                        This action cannot be undone.
                      </p>
                    </div>
                  </div>
                  <div className="relative flex-1 py-6 px-4 sm:px-6">
                    <div className="flex flex-col h-full justify-between">
                      <div>
                        <div className="flex items-center justify-center h-24 w-24 rounded-full bg-red-100 mx-auto mb-6">
                          <Trash2 className="h-12 w-12 text-red-600" />
                        </div>
                        <h3 className="text-xl font-bold text-gray-900 text-center mb-4">Are you absolutely sure?</h3>
                        <p className="text-gray-600 text-center">
                          You are about to permanently delete this listing. All associated messages and data for this room will be removed.
                        </p>
                      </div>

                      <div className="flex-shrink-0 px-4 py-4 flex justify-end gap-3 border-t border-gray-200">
                        <button
                          type="button"
                          className="bg-white py-2 px-4 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                          onClick={() => setShowDeleteModal(false)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="inline-flex justify-center py-2 px-4 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50"
                          onClick={handleDelete}
                          disabled={deleting}
                        >
                          {deleting ? 'Deleting...' : 'Yes, Delete Listing'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
