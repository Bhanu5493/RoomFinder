import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { getRecommendations } from '../services/geminiService';

export const Dashboard = () => {
  const { user, token } = useAuth();
  const [favorites, setFavorites] = useState<any[]>([]);
  const [myRooms, setMyRooms] = useState<any[]>([]);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string, type: 'success' | 'error' } | null>(null);

  const fetchData = async () => {
    if (!user || !token) return;
    setLoading(true);
    try {
      console.log('Dashboard Fetching Data for User:', user.id, user.role);
      const favRes = await fetch('/api/favorites', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const favData = await favRes.json();
      if (Array.isArray(favData)) {
        setFavorites(favData);
      }

      const myRoomsRes = await fetch('/api/rooms', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const allRooms = await myRoomsRes.json();
      if (Array.isArray(allRooms)) {
        const filtered = allRooms.filter(r => {
          const isOwner = Number(r.owner_id) === Number(user.id);
          const isAdmin = user.role === 'admin';
          return isOwner || isAdmin;
        });
        console.log('Dashboard My Rooms Filtered:', filtered.length, 'out of', allRooms.length);
        setMyRooms(filtered);
      }

      // Handle recommendations in the frontend
      if (Array.isArray(favData) && favData.length > 0 && Array.isArray(allRooms)) {
        setRecLoading(true);
        setRecError(null);
        try {
          const recommendedIds = await getRecommendations(favData, allRooms);
          if (Array.isArray(recommendedIds) && recommendedIds.length > 0) {
            const recommendedRooms = allRooms.filter(r => recommendedIds.includes(r.id));
            setRecommendations(recommendedRooms);
          }
        } catch (e: any) {
          console.error('Frontend Recommendation Error:', e);
          setRecError(e.message || 'Failed to generate recommendations');
        } finally {
          setRecLoading(false);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [user, token]);

  const handleDeleteRoom = async (roomId: number) => {
    setDeleteLoading(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/rooms/${roomId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setMessage({ text: 'Listing deleted successfully', type: 'success' });
        setDeleteConfirmId(null);
        fetchData();
      } else {
        const data = await res.json();
        setMessage({ text: data.error || 'Failed to delete', type: 'error' });
      }
    } catch (e) {
      console.error(e);
      setMessage({ text: 'Error deleting listing', type: 'error' });
    } finally {
      setDeleteLoading(false);
      // Auto hide message after 3 seconds
      setTimeout(() => setMessage(null), 3000);
    }
  };

  if (!user) return <div className="p-8 text-center">Please login to view dashboard.</div>;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Welcome, {user.name}</h1>
        {user.role === 'admin' && (
          <span className="ml-4 inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-red-100 text-red-800 border border-red-200">
            Administrator
          </span>
        )}
      </div>

      {message && (
        <div className={`mb-4 p-4 rounded-md ${message.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* My Listings Section */}
        <div className="lg:col-span-2 space-y-8">
          <div className="bg-white shadow rounded-lg p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold text-gray-900">Your Listings</h2>
              <Link to="/post-room" className="text-indigo-600 hover:text-indigo-500 text-sm font-medium">
                + Post New Room
              </Link>
            </div>
            {loading ? (
              <p>Loading...</p>
            ) : myRooms.length > 0 ? (
              <>
                {/* Desktop Table View */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Title</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Price</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {myRooms.map((room) => (
                        <tr key={room.id}>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm font-medium text-gray-900">{room.title}</div>
                            <div className="text-sm text-gray-500 truncate max-w-[200px]">{room.location}</div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">₹{room.price}</td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {room.is_fraud_suspected ? (
                              <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">Flagged</span>
                            ) : (
                              <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">Active</span>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                            <Link to={`/rooms/${room.id}`} className="text-indigo-600 hover:text-indigo-900 mr-4">View</Link>
                            <button 
                              onClick={() => setDeleteConfirmId(room.id)}
                              className="text-red-600 hover:text-red-900"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card View */}
                <div className="sm:hidden space-y-4">
                  {myRooms.map((room) => (
                    <div key={room.id} className="border border-gray-200 rounded-lg p-4 space-y-2">
                      <div className="flex justify-between items-start">
                        <h3 className="font-medium text-gray-900 truncate pr-2">{room.title}</h3>
                        <span className="text-indigo-600 font-bold">₹{room.price}</span>
                      </div>
                      <p className="text-xs text-gray-500 truncate">{room.location}</p>
                      <div className="flex justify-between items-center pt-2">
                        {room.is_fraud_suspected ? (
                          <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-red-100 text-red-800">Flagged</span>
                        ) : (
                          <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-green-100 text-green-800">Active</span>
                        )}
                        <div className="flex space-x-3">
                          <Link to={`/rooms/${room.id}`} className="text-xs text-indigo-600 font-medium">View</Link>
                          <button 
                            onClick={() => setDeleteConfirmId(room.id)}
                            className="text-xs text-red-600 font-medium"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-gray-500">You haven't posted any rooms yet.</p>
            )}
          </div>

          {/* Favorites Section */}
          <div className="bg-white shadow rounded-lg p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Your Favorites</h2>
            {loading ? (
              <p>Loading...</p>
            ) : favorites.length > 0 ? (
              <ul className="divide-y divide-gray-200">
                {favorites.map((room) => (
                  <li key={room.id} className="py-4 flex">
                    <div className="ml-3">
                      <p className="text-sm font-medium text-gray-900">{room.title}</p>
                      <p className="text-sm text-gray-500">₹{room.price}/month - {room.location}</p>
                      <Link to={`/rooms/${room.id}`} className="text-indigo-600 hover:text-indigo-900 text-sm">
                        View details
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-gray-500">No favorites yet.</p>
            )}
          </div>
        </div>

        {/* AI Recommendations Section */}
        <div className="lg:col-span-1">
          <div className="bg-white shadow rounded-lg p-6 border-2 border-indigo-100 sticky top-8">
            <div className="flex items-center mb-4">
              <h2 className="text-xl font-semibold text-indigo-900">AI Recommendations</h2>
              <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
                Smart
              </span>
            </div>
            {recLoading ? (
              <p className="text-indigo-600 animate-pulse">AI is thinking...</p>
            ) : recError ? (
              <div className="text-red-500 text-sm bg-red-50 p-3 rounded-md">
                {recError}
              </div>
            ) : recommendations.length > 0 ? (
              <ul className="divide-y divide-gray-200">
                {recommendations.map((room) => (
                  <li key={room.id} className="py-4 flex">
                    <div className="ml-3">
                      <p className="text-sm font-medium text-gray-900">{room.title}</p>
                      <p className="text-sm text-gray-500">₹{room.price}/month - {room.location}</p>
                      <Link to={`/rooms/${room.id}`} className="text-indigo-600 hover:text-indigo-900 text-sm">
                        View details
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-gray-500">Not enough data for recommendations yet. Try favoriting some rooms!</p>
            )}
          </div>
        </div>
      </div>

      {/* Delete Confirmation Sheet */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 overflow-hidden">
            {/* Background overlay */}
            <div 
              className="absolute inset-0 bg-gray-500 bg-opacity-75 transition-opacity" 
              aria-hidden="true" 
              onClick={() => setDeleteConfirmId(null)}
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
                          onClick={() => setDeleteConfirmId(null)}
                        >
                          <span className="sr-only">Close panel</span>
                          <svg className="h-6 w-6" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                          </svg>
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
                          <svg className="h-12 w-12 text-red-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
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
                          onClick={() => setDeleteConfirmId(null)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="inline-flex justify-center py-2 px-4 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50"
                          onClick={() => deleteConfirmId && handleDeleteRoom(deleteConfirmId)}
                          disabled={deleteLoading}
                        >
                          {deleteLoading ? 'Deleting...' : 'Yes, Delete Listing'}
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
