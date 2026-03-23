import React, { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, MapPin, IndianRupee, Home as HomeIcon, Phone, Navigation, Trash2 } from 'lucide-react';
import { State, City } from 'country-state-city';
import { useAuth } from '../context/AuthContext';

export const RoomListings = () => {
  const { user, token } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [rooms, setRooms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [nearMeLoading, setNearMeLoading] = useState(false);
  
  // Filters
  const [selectedState, setSelectedState] = useState(searchParams.get('stateCode') || '');
  const [selectedCity, setSelectedCity] = useState(searchParams.get('city') || '');
  const [selectedLocality, setSelectedLocality] = useState(searchParams.get('locality') || '');
  const [location, setLocation] = useState(searchParams.get('location') || '');
  const [type, setType] = useState(searchParams.get('type') || '');
  const [nearCoords, setNearCoords] = useState<{ lat: number, lng: number } | null>(null);

  const localities: { [key: string]: string[] } = {
    'Hyderabad': ['Balanagar', 'Chintal', 'KPHB', 'Kukatpally', 'Madhapur', 'Gachibowli', 'Kondapur', 'Miyapur', 'Banjara Hills', 'Jubilee Hills', 'Ameerpet', 'Secunderabad'],
    'Visakhapatnam': ['Gajuwaka', 'MVP Colony', 'Seethammadhara', 'Madhurawada', 'Dwaraka Nagar'],
    'Vijayawada': ['Benz Circle', 'Governorpet', 'Patamata', 'Gunadala'],
  };
  const [minPrice, setMinPrice] = useState(searchParams.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');

  const fetchRooms = useCallback(async (coords?: { lat: number, lng: number }) => {
    setLoading(true);
    try {
      const queryParams = new URLSearchParams();
      
      const stateObj = State.getStatesOfCountry('IN').find(s => s.isoCode === selectedState);
      
      const searchLocation = selectedLocality ? `${selectedLocality} ${location}`.trim() : location;
      
      if (searchLocation) queryParams.append('location', searchLocation);
      if (selectedCity) queryParams.append('city', selectedCity);
      if (stateObj) queryParams.append('state', stateObj.name);
      if (type) queryParams.append('type', type);
      if (minPrice) queryParams.append('minPrice', minPrice);
      if (maxPrice) queryParams.append('maxPrice', maxPrice);

      if (coords) {
        queryParams.append('nearLat', coords.lat.toString());
        queryParams.append('nearLng', coords.lng.toString());
        queryParams.append('radius', '50'); // 50km
      } else if (nearCoords) {
        queryParams.append('nearLat', nearCoords.lat.toString());
        queryParams.append('nearLng', nearCoords.lng.toString());
        queryParams.append('radius', '50');
      }

      const res = await fetch(`/api/rooms?${queryParams.toString()}`);
      const data = await res.json();
      if (Array.isArray(data)) {
        setRooms(data);
      } else {
        setRooms([]);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [selectedState, selectedCity, selectedLocality, location, type, minPrice, maxPrice, nearCoords]);

  const handleNearMe = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser');
      return;
    }

    setNearMeLoading(true);
    
    const options = {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0
    };

    const success = (pos: GeolocationPosition) => {
      const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setNearCoords(coords);
      fetchRooms(coords);
      setNearMeLoading(false);
    };

    const error = (err: GeolocationPositionError) => {
      console.error('Geolocation error in listings:', err);
      
      if (options.enableHighAccuracy) {
        console.log('Retrying with low accuracy in listings...');
        navigator.geolocation.getCurrentPosition(success, (err2) => {
          alert('Unable to retrieve your location. Please ensure location permissions are granted.');
          setNearMeLoading(false);
        }, { ...options, enableHighAccuracy: false });
      } else {
        alert('Unable to retrieve your location. Please ensure location permissions are granted.');
        setNearMeLoading(false);
      }
    };

    navigator.geolocation.getCurrentPosition(success, error, options);
  };

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setNearCoords(null); // Clear near me if manual search
    
    // Update URL params
    const params: any = {};
    if (selectedState) params.stateCode = selectedState;
    if (selectedCity) params.city = selectedCity;
    if (selectedLocality) params.locality = selectedLocality;
    if (location) params.location = location;
    if (type) params.type = type;
    if (minPrice) params.minPrice = minPrice;
    if (maxPrice) params.maxPrice = maxPrice;
    setSearchParams(params);
    
    fetchRooms();
  };

  const handleDelete = async (roomId: number) => {
    if (!window.confirm('Are you sure you want to delete this listing?')) return;
    
    try {
      const res = await fetch(`/api/rooms/${roomId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        alert('Listing deleted successfully');
        fetchRooms();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to delete');
      }
    } catch (e) {
      console.error(e);
      alert('Error deleting listing');
    }
  };

  const states = State.getStatesOfCountry('IN');
  const cities = selectedState ? City.getCitiesOfState('IN', selectedState) : [];

  // Prioritize AP and TS
  const apState = states.find(s => s.isoCode === 'AP');
  const tsState = states.find(s => s.isoCode === 'TG');
  const otherStates = states.filter(s => s.isoCode !== 'AP' && s.isoCode !== 'TG');
  const sortedStates = [
    ...(apState ? [apState] : []),
    ...(tsState ? [tsState] : []),
    ...otherStates
  ];

  const [showFilters, setShowFilters] = useState(false);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8 bg-white p-4 sm:p-6 rounded-lg shadow">
        <div className="flex justify-between items-center mb-4 md:hidden">
          <h2 className="text-lg font-semibold text-gray-900">Filters</h2>
          <button 
            onClick={() => setShowFilters(!showFilters)}
            className="text-indigo-600 font-medium flex items-center"
          >
            {showFilters ? 'Hide Filters' : 'Show Filters'}
            <Search className="ml-1 h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSearch} className={`${showFilters ? 'grid' : 'hidden'} md:grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4`}>
          <div>
            <label className="block text-sm font-medium text-gray-700">State</label>
            <select
              value={selectedState}
              onChange={(e) => {
                setSelectedState(e.target.value);
                setSelectedCity('');
              }}
              className="mt-1 block w-full py-2 px-3 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
            >
              <option value="">Any State</option>
              {sortedStates.map(s => (
                <option key={s.isoCode} value={s.isoCode}>{s.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">City</label>
            <select
              value={selectedCity}
              onChange={(e) => {
                setSelectedCity(e.target.value);
                setSelectedLocality('');
              }}
              disabled={!selectedState}
              className="mt-1 block w-full py-2 px-3 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm disabled:bg-gray-100"
            >
              <option value="">Any City</option>
              {cities.map(c => (
                <option key={c.name} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>

          {selectedCity && localities[selectedCity] && (
            <div>
              <label className="block text-sm font-medium text-gray-700">Locality</label>
              <select
                value={selectedLocality}
                onChange={(e) => setSelectedLocality(e.target.value)}
                className="mt-1 block w-full py-2 px-3 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
              >
                <option value="">Any Locality</option>
                {localities[selectedCity].map(l => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700">Keyword</label>
            <div className="mt-1 relative rounded-md shadow-sm">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <MapPin className="h-4 w-4 text-gray-400" />
              </div>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="focus:ring-indigo-500 focus:border-indigo-500 block w-full pl-10 sm:text-sm border-gray-300 rounded-md py-2 px-3 border"
                placeholder="e.g. Madhapur"
              />
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700">Room Type</label>
            <div className="mt-1 relative rounded-md shadow-sm">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <HomeIcon className="h-4 w-4 text-gray-400" />
              </div>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="focus:ring-indigo-500 focus:border-indigo-500 block w-full pl-10 sm:text-sm border-gray-300 rounded-md py-2 px-3 border bg-white"
              >
                <option value="">Any</option>
                <option value="1BHK">1 BHK</option>
                <option value="2BHK">2 BHK</option>
                <option value="single">Single Room</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Min Price</label>
            <div className="mt-1 relative rounded-md shadow-sm">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <IndianRupee className="h-4 w-4 text-gray-400" />
              </div>
              <input
                type="number"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                className="focus:ring-indigo-500 focus:border-indigo-500 block w-full pl-10 sm:text-sm border-gray-300 rounded-md py-2 px-3 border"
                placeholder="Min"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Max Price</label>
            <div className="mt-1 relative rounded-md shadow-sm">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <IndianRupee className="h-4 w-4 text-gray-400" />
              </div>
              <input
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="focus:ring-indigo-500 focus:border-indigo-500 block w-full pl-10 sm:text-sm border-gray-300 rounded-md py-2 px-3 border"
                placeholder="Max"
              />
            </div>
          </div>

          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="flex-1 bg-indigo-600 border border-transparent rounded-md shadow-sm py-2 px-4 inline-flex justify-center text-sm font-medium text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
            >
              <Search className="h-5 w-5 mr-2" />
              Search
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedState('');
                setSelectedCity('');
                setSelectedLocality('');
                setLocation('');
                setType('');
                setMinPrice('');
                setMaxPrice('');
                setNearCoords(null);
                setSearchParams({});
                fetchRooms();
              }}
              className="bg-gray-200 border border-transparent rounded-md shadow-sm py-2 px-3 inline-flex justify-center text-sm font-medium text-gray-700 hover:bg-gray-300 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500"
              title="Clear all filters"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={handleNearMe}
              disabled={nearMeLoading}
              className="bg-green-600 border border-transparent rounded-md shadow-sm py-2 px-3 inline-flex justify-center text-sm font-medium text-white hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50"
              title="Find rooms near me"
            >
              <Navigation className={`h-5 w-5 ${nearMeLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </form>
      </div>

      {loading ? (
        <div className="text-center py-12">Loading rooms...</div>
      ) : rooms.length === 0 ? (
        <div className="text-center py-12 text-gray-500">No rooms found matching your criteria.</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {rooms.map((room) => {
            let images = [];
            try {
              images = JSON.parse(room.images || '[]');
            } catch (e) {
              console.error("Failed to parse images", e);
            }
            const mainImage = images[0] || 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80';
            
            return (
              <div key={room.id} className="bg-white rounded-lg shadow-md overflow-hidden hover:shadow-lg transition-shadow duration-300">
                <div className="relative h-48">
                  <img src={mainImage} alt={room.title} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  {room.is_fraud_suspected === 1 && (
                    <div className="absolute top-2 right-2 bg-red-600 text-white text-xs font-bold px-2 py-1 rounded">
                      Suspicious Listing
                    </div>
                  )}
                  <div className="absolute bottom-0 left-0 bg-indigo-600 text-white px-3 py-1 font-bold">
                    ₹{room.price}/mo
                  </div>
                </div>
                <div className="p-4">
                  <h3 className="text-lg font-semibold text-gray-900 mb-1 truncate">{room.title}</h3>
                  <div className="flex items-center text-gray-500 text-sm mb-2">
                    <MapPin className="h-4 w-4 mr-1" />
                    {room.location}
                  </div>
                  <div className="flex items-center text-gray-500 text-sm mb-4">
                    <HomeIcon className="h-4 w-4 mr-1" />
                    {room.type}
                  </div>
                  <div className="flex gap-2">
                    <Link
                      to={`/rooms/${room.id}`}
                      className="flex-1 text-center bg-indigo-50 text-indigo-700 hover:bg-indigo-100 py-2 rounded-md font-medium transition-colors"
                    >
                      View Details
                    </Link>
                    {room.phone && (
                      <a
                        href={`tel:${room.phone}`}
                        className="p-2 bg-green-50 text-green-700 hover:bg-green-100 rounded-md transition-colors"
                        title="Call Owner"
                      >
                        <Phone className="h-5 w-5" />
                      </a>
                    )}
                    {user?.role === 'admin' && (
                      <button
                        onClick={() => handleDelete(room.id)}
                        className="p-2 bg-red-50 text-red-700 hover:bg-red-100 rounded-md transition-colors"
                        title="Delete (Admin)"
                      >
                        <Trash2 className="h-5 w-5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
