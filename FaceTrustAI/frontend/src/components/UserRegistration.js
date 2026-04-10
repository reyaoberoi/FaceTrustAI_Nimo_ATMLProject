import React, { useState, useRef } from "react";
import Webcam from "react-webcam";
import axios from "axios";

const API_URL = "http://localhost:8000";

function UserRegistration() {

  const webcamRef = useRef(null);

  const [userId, setUserId] = useState("");
  const [name, setName] = useState("");
  const [capturedImage, setCapturedImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);
  const [cameraKey, setCameraKey] = useState(0);

  const captureImage = () => {
    const imageSrc = webcamRef.current.getScreenshot();
    if (imageSrc) {
      setCapturedImage(imageSrc);
    } else {
      alert("Failed to capture image. Please ensure camera is ready.");
    }
  };

  const handleRetake = () => {
    setCapturedImage(null);
    setCameraKey(prev => prev + 1); // Force camera restart
  };

  const registerUser = async () => {

    if (!userId || !name || !capturedImage) {
      alert("Fill all fields");
      return;
    }

    setLoading(true);
    setMessage(null);

    try {

      const blob = await fetch(capturedImage).then(res => res.blob());

      const formData = new FormData();
      formData.append("user_id", userId);
      formData.append("name", name);
      formData.append("image", blob, "capture.jpg");

      const response = await axios.post(
        `${API_URL}/api/register-user`,
        formData
      );

      setMessage({
        type: "success",
        text: response.data.message
      });

      setUserId("");
      setName("");
      setCapturedImage(null);
      setCameraKey(prev => prev + 1);

    } catch (error) {

      setMessage({
        type: "error",
        text: "Registration failed. Face might not be detectable."
      });

    }

    setLoading(false);
  };

  return (

    <div className="max-w-2xl mx-auto bg-white rounded-lg shadow-lg p-6 border border-gray-100">

      <h2 className="text-3xl font-extrabold mb-6 text-gray-800">
        Create Biometric Profile
      </h2>

      <div className="space-y-4 mb-6">
        <div>
          <label className="block text-sm font-medium text-gray-600 mb-1">User Identifier</label>
          <input
            type="text"
            placeholder="e.g. john_doe_77"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-indigo-400 outline-none transition-all"
          />
        </div>

        <div>
           <label className="block text-sm font-medium text-gray-600 mb-1">Full Name</label>
          <input
            type="text"
            placeholder="e.g. John Doe"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-indigo-400 outline-none transition-all"
          />
        </div>
      </div>

      <div className="relative aspect-video bg-gray-50 rounded-xl overflow-hidden border-2 border-dashed border-gray-200 mb-6">
        {!capturedImage ? (
          <Webcam
            key={cameraKey}
            ref={webcamRef}
            screenshotFormat="image/jpeg"
            className="w-full h-full object-cover"
            mirrored={true}
            onUserMediaError={() => alert("Camera access denied.")}
          />
        ) : (
          <img src={capturedImage} alt="Captured" className="w-full h-full object-cover animate-in fade-in zoom-in duration-300" />
        )}
      </div>

      {!capturedImage ? (
        <button
          onClick={captureImage}
          className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-4 rounded-xl mt-3 font-bold text-lg shadow-lg transition-all"
        >
          Take Snapshot
        </button>
      ) : (
        <div className="flex gap-4 mt-3">
          <button
            onClick={handleRetake}
            className="flex-1 bg-white border-2 border-gray-200 text-gray-600 py-4 rounded-xl font-bold hover:bg-gray-50 transition-all"
          >
            Retake
          </button>

          <button
            onClick={registerUser}
            disabled={loading}
            className="flex-1 bg-green-600 hover:bg-green-700 text-white py-4 rounded-xl font-bold text-lg shadow-lg transition-all disabled:opacity-50"
          >
            {loading ? "Saving Profile..." : "Confirm & Save"}
          </button>
        </div>
      )}

      {message && (
        <div className={`p-4 mt-6 rounded-xl border-2 animate-in slide-in-from-bottom-2 duration-300 ${
          message.type === "success"
            ? "bg-green-50 border-green-100 text-green-800"
            : "bg-red-50 border-red-100 text-red-800"
        }`}>
          <div className="flex items-center gap-2">
            <span className="text-xl">{message.type === "success" ? "✅" : "❌"}</span>
            <span className="font-medium">{message.text}</span>
          </div>
        </div>
      )}

    </div>

  );

}

export default UserRegistration;