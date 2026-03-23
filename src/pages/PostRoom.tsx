import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { Country, State, City } from 'country-state-city';
import { Upload, X, Image as ImageIcon, Phone, MapPin, Home as HomeIcon, Navigation } from 'lucide-react';
import { analyzeFraud } from '../services/geminiService';

// Fix Leaflet icon issue
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const ChangeView = ({ center, zoom }: { center: [number, number], zoom: number }) => {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom);
  }, [center, zoom, map]);
  return null;
};

export const PostRoom = () => {
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [phone, setPhone] = useState('');
  const [type, setType] = useState('1BHK');
  const [selectedState, setSelectedState] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [location, setLocation] = useState('');
  const [position, setPosition] = useState<[number, number]>([28.6139, 77.2090]); // Default New Delhi, India
  const [images, setImages] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedLocality, setSelectedLocality] = useState('');
  const [houseNo, setHouseNo] = useState('');
  const [street, setStreet] = useState('');
  const [landmark, setLandmark] = useState('');
  const [locationCaptured, setLocationCaptured] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const localities: { [key: string]: string[] } = {
    'Hyderabad': ['Balanagar', 'Chintal', 'KPHB', 'Kukatpally', 'Madhapur', 'Gachibowli', 'Kondapur', 'Miyapur', 'Banjara Hills', 'Jubilee Hills', 'Ameerpet', 'Secunderabad'],
    'Visakhapatnam': ['Gajuwaka', 'MVP Colony', 'Seethammadhara', 'Madhurawada', 'Dwaraka Nagar'],
    'Vijayawada': ['Benz Circle', 'Governorpet', 'Patamata', 'Gunadala'],
  };

  const states = State.getStatesOfCountry('IN');
  const cities = selectedState ? City.getCitiesOfState('IN', selectedState) : [];

  // Prioritize AP and TS
  const apState = states.find(s => s.isoCode === 'AP');
  const tsState = states.find(s => s.isoCode === 'TG'); // Telangana code is TG in this lib
  const otherStates = states.filter(s => s.isoCode !== 'AP' && s.isoCode !== 'TG');
  const sortedStates = [
    ...(apState ? [apState] : []),
    ...(tsState ? [tsState] : []),
    ...otherStates
  ];

  const handleStateChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const stateCode = e.target.value;
    setSelectedState(stateCode);
    setSelectedCity('');
    const stateObj = states.find(s => s.isoCode === stateCode);
    if (stateObj) {
      // Don't overwrite location if it's already a detailed address
      // But for initial selection, we can set it
      if (!location) setLocation(`${stateObj.name}`);
      if (stateObj.latitude && stateObj.longitude) {
        setPosition([parseFloat(stateObj.latitude), parseFloat(stateObj.longitude)]);
      }
    }
  };

  const handleCityChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const cityName = e.target.value;
    setSelectedCity(cityName);
    setSelectedLocality('');
    const cityObj = cities.find(c => c.name === cityName);
    if (cityObj) {
      if (cityObj.latitude && cityObj.longitude) {
        setPosition([parseFloat(cityObj.latitude), parseFloat(cityObj.longitude)]);
      }
    }
  };

  const handleLocalityChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const locality = e.target.value;
    setSelectedLocality(locality);
    if (locality) {
      setLocation(`${locality}, ${selectedCity}`);
    }
  };

  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser');
      return;
    }

    setLoading(true);
    setError('');
    
    const options = {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0
    };

    const success = (pos: GeolocationPosition) => {
      const newPos: [number, number] = [pos.coords.latitude, pos.coords.longitude];
      console.log('Location captured:', newPos);
      setPosition(newPos);
      setLocationCaptured(true);
      setShowMap(true);
      setLoading(false);
      setError('');
    };

    const error = (err: GeolocationPositionError) => {
      console.error('Geolocation error:', err);
      
      // If high accuracy failed, try one more time with low accuracy
      if (options.enableHighAccuracy) {
        console.log('Retrying with low accuracy...');
        navigator.geolocation.getCurrentPosition(success, (err2) => {
          let msg = 'Unable to retrieve your location.';
          if (err2.code === 1) msg = 'Location permission denied. Please enable location access in your browser settings.';
          else if (err2.code === 2) msg = 'Location position unavailable.';
          else if (err2.code === 3) msg = 'Location request timed out.';
          setError(msg);
          setLoading(false);
        }, { ...options, enableHighAccuracy: false });
      } else {
        let msg = 'Unable to retrieve your location.';
        if (err.code === 1) msg = 'Location permission denied. Please enable location access in your browser settings.';
        else if (err.code === 2) msg = 'Location position unavailable.';
        else if (err.code === 3) msg = 'Location request timed out.';
        setError(msg);
        setLoading(false);
      }
    };

    navigator.geolocation.getCurrentPosition(success, error, options);
  };

  if (!user) {
    return <div className="p-8 text-center text-red-600">Please login to post a room.</div>;
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const newImages: string[] = [];
    let processedCount = 0;

    Array.from(files).forEach((file: File) => {
      if (!file.type.startsWith('image/')) {
        setError('Only image files are allowed');
        return;
      }

      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          
          // Max dimension 1200px
          const MAX_DIM = 1200;
          if (width > height) {
            if (width > MAX_DIM) {
              height *= MAX_DIM / width;
              width = MAX_DIM;
            }
          } else {
            if (height > MAX_DIM) {
              width *= MAX_DIM / height;
              height = MAX_DIM;
            }
          }
          
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          
          // Compress to 0.7 quality
          const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7);
          newImages.push(compressedBase64);
          processedCount++;
          
          if (processedCount === files.length) {
            setImages(prev => [...prev, ...newImages]);
            if (fileInputRef.current) fileInputRef.current.value = '';
          }
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (images.length === 0) {
      setError('Please add at least one image URL');
      return;
    }
    setError('');
    setLoading(true);

    try {
      const stateObj = states.find(s => s.isoCode === selectedState);
      const fullAddress = `${houseNo ? houseNo + ', ' : ''}${street}${landmark ? ' (Near ' + landmark + ')' : ''}, ${selectedLocality ? selectedLocality + ', ' : ''}${selectedCity}, ${stateObj?.name || ''}`;
      
      // AI Fraud Detection (Frontend)
      let isFraud = false;
      let fraudReason = "";
      try {
        const result = await analyzeFraud({
          title,
          description,
          price: parseFloat(price) || 0,
          type,
          location: fullAddress,
          phone,
        });
        isFraud = result.isFraud;
        fraudReason = result.reason;
      } catch (e) {
        console.error("AI Fraud Detection failed", e);
      }

      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title,
          description,
          price: parseFloat(price) || 0,
          type,
          location: fullAddress,
          city: selectedCity,
          state: stateObj?.name || '',
          lat: position[0],
          lng: position[1],
          images,
          phone,
          is_fraud_suspected: isFraud ? 1 : 0,
          fraud_reason: fraudReason,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to post room');

      navigate(`/rooms/${data.id}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="bg-white shadow px-4 py-5 sm:rounded-lg sm:p-6">
        <div className="md:grid md:grid-cols-3 md:gap-6">
          <div className="md:col-span-1">
            <h3 className="text-lg font-medium leading-6 text-gray-900">Post a Room</h3>
            <p className="mt-1 text-sm text-gray-500">
              Provide detailed information about the room you are renting out. Our AI will analyze the listing to ensure quality and safety.
            </p>
          </div>
          <div className="mt-5 md:mt-0 md:col-span-2">
            <form onSubmit={handleSubmit}>
              <div className="grid grid-cols-6 gap-6">
                <div className="col-span-6">
                  <label className="block text-sm font-medium text-gray-700">Title</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="mt-1 focus:ring-indigo-500 focus:border-indigo-500 block w-full shadow-sm sm:text-sm border-gray-300 rounded-md border p-2"
                  />
                </div>

                <div className="col-span-6">
                  <label className="block text-sm font-medium text-gray-700">Description</label>
                  <textarea
                    required
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="mt-1 focus:ring-indigo-500 focus:border-indigo-500 block w-full shadow-sm sm:text-sm border-gray-300 rounded-md border p-2"
                  />
                </div>

                <div className="col-span-6 sm:col-span-3">
                  <label className="block text-sm font-medium text-gray-700">Price (per month)</label>
                  <div className="mt-1 relative rounded-md shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <span className="text-gray-500 sm:text-sm">₹</span>
                    </div>
                    <input
                      type="number"
                      required
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="focus:ring-indigo-500 focus:border-indigo-500 block w-full pl-7 sm:text-sm border-gray-300 rounded-md border p-2"
                      placeholder="0.00"
                    />
                  </div>
                </div>

                <div className="col-span-6 sm:col-span-3">
                  <label className="block text-sm font-medium text-gray-700">Room Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="mt-1 block w-full py-2 px-3 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                  >
                    <option value="1BHK">1 BHK</option>
                    <option value="2BHK">2 BHK</option>
                    <option value="single">Single Room</option>
                  </select>
                </div>

                <div className="col-span-6 sm:col-span-3">
                  <label className="block text-sm font-medium text-gray-700">Phone Number</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1 focus:ring-indigo-500 focus:border-indigo-500 block w-full shadow-sm sm:text-sm border-gray-300 rounded-md border p-2"
                    placeholder="e.g. +91 9876543210"
                  />
                </div>

                <div className="col-span-6 sm:col-span-3">
                  <label className="block text-sm font-medium text-gray-700">State</label>
                  <select
                    value={selectedState}
                    onChange={handleStateChange}
                    className="mt-1 block w-full py-2 px-3 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                  >
                    <option value="">Select State</option>
                    {sortedStates.map(s => (
                      <option key={s.isoCode} value={s.isoCode}>{s.name}</option>
                    ))}
                  </select>
                </div>

                <div className="col-span-6 sm:col-span-3">
                  <label className="block text-sm font-medium text-gray-700">City</label>
                  <select
                    value={selectedCity}
                    onChange={handleCityChange}
                    disabled={!selectedState}
                    className="mt-1 block w-full py-2 px-3 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm disabled:bg-gray-100"
                  >
                    <option value="">Select City</option>
                    {cities.map(c => (
                      <option key={c.name} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>

                {selectedCity && localities[selectedCity] && (
                  <div className="col-span-6 sm:col-span-3">
                    <label className="block text-sm font-medium text-gray-700">Locality / Area</label>
                    <select
                      value={selectedLocality}
                      onChange={handleLocalityChange}
                      className="mt-1 block w-full py-2 px-3 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    >
                      <option value="">Select Locality</option>
                      {localities[selectedCity].map(l => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="col-span-6">
                  <h4 className="text-sm font-medium text-gray-900 mb-4 border-b pb-2">Address & Location</h4>
                  <div className="grid grid-cols-6 gap-4">
                    <div className="col-span-6 sm:col-span-2">
                      <label className="block text-sm font-medium text-gray-700">House/Flat No.</label>
                      <input
                        type="text"
                        value={houseNo}
                        onChange={(e) => setHouseNo(e.target.value)}
                        className="mt-1 focus:ring-indigo-500 focus:border-indigo-500 block w-full shadow-sm sm:text-sm border-gray-300 rounded-md border p-2"
                        placeholder="e.g. Flat 402"
                      />
                    </div>
                    <div className="col-span-6 sm:col-span-4">
                      <label className="block text-sm font-medium text-gray-700">Building / Apartment Name</label>
                      <input
                        type="text"
                        required
                        value={street}
                        onChange={(e) => setStreet(e.target.value)}
                        className="mt-1 focus:ring-indigo-500 focus:border-indigo-500 block w-full shadow-sm sm:text-sm border-gray-300 rounded-md border p-2"
                        placeholder="e.g. Sai Residency"
                      />
                    </div>
                    <div className="col-span-6">
                      <label className="block text-sm font-medium text-gray-700">Landmark (Optional)</label>
                      <input
                        type="text"
                        value={landmark}
                        onChange={(e) => setLandmark(e.target.value)}
                        className="mt-1 focus:ring-indigo-500 focus:border-indigo-500 block w-full shadow-sm sm:text-sm border-gray-300 rounded-md border p-2"
                        placeholder="e.g. Near Metro Station"
                      />
                    </div>
                  </div>
                </div>

                <div className="col-span-6">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Home Location</label>
                  <div className="flex flex-col space-y-4">
                    <div className="flex items-center space-x-4">
                      <button
                        type="button"
                        onClick={getCurrentLocation}
                        className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                      >
                        <Navigation className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
                        {loading ? 'Locating...' : 'Use Current Location'}
                      </button>
                      {locationCaptured && (
                        <span className="text-sm text-green-600 flex items-center font-medium">
                          <MapPin className="h-4 w-4 mr-1" />
                          Location Captured
                        </span>
                      )}
                    </div>
                    
                    {showMap && (
                      <div className="h-64 w-full rounded-md border border-gray-300 overflow-hidden relative">
                        <MapContainer center={position} zoom={15} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
                          <ChangeView center={position} zoom={15} />
                          <TileLayer
                            attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
                            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                          />
                          <Marker position={position} />
                        </MapContainer>
                        <button
                          type="button"
                          onClick={() => setShowMap(false)}
                          className="absolute top-2 right-2 z-[1000] bg-white p-1 rounded-full shadow-md hover:bg-gray-100"
                        >
                          <X className="h-4 w-4 text-gray-500" />
                        </button>
                      </div>
                    )}
                    
                    {!locationCaptured && !loading && (
                      <p className="text-xs text-gray-500 italic">
                        Tip: Click "Use Current Location" while you are at the property for the best accuracy.
                      </p>
                    )}
                  </div>
                </div>

                <div className="col-span-6">
                  <label className="block text-sm font-medium text-gray-700">Room Images</label>
                  <div 
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-gray-300 border-dashed rounded-md cursor-pointer hover:border-indigo-500 transition-colors"
                  >
                    <div className="space-y-1 text-center">
                      <Upload className="mx-auto h-12 w-12 text-gray-400" />
                      <div className="flex text-sm text-gray-600">
                        <span className="relative rounded-md font-medium text-indigo-600 hover:text-indigo-500 focus-within:outline-none">
                          Upload files
                        </span>
                        <p className="pl-1">or drag and drop</p>
                      </div>
                      <p className="text-xs text-gray-500">PNG, JPG, GIF up to 10MB each</p>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </div>
                  
                  {images.length > 0 && (
                    <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                      {images.map((img, idx) => (
                        <div key={idx} className="relative h-24 rounded-md overflow-hidden group">
                          <img src={img} alt={`Preview ${idx}`} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                          <button
                            type="button"
                            onClick={() => setImages(images.filter((_, i) => i !== idx))}
                            className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {error && (
                <div className="mt-4 text-red-600 text-sm bg-red-50 p-3 rounded-md">
                  {error}
                </div>
              )}

              <div className="mt-6 text-right">
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex justify-center py-2 px-4 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                >
                  {loading ? 'Posting & Analyzing...' : 'Post Room'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
