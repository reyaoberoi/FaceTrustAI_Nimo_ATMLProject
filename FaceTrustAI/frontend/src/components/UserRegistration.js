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

  const captureImage = () => {
    const imageSrc = webcamRef.current.getScreenshot();
    setCapturedImage(imageSrc);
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

    } catch (error) {

      setMessage({
        type: "error",
        text: "Registration failed"
      });

    }

    setLoading(false);
  };

  return (

    <div className="max-w-2xl mx-auto bg-white rounded-lg shadow-lg p-6">

      <h2 className="text-2xl font-bold mb-6">
        User Registration
      </h2>

      <input
        type="text"
        placeholder="User ID"
        value={userId}
        onChange={(e) => setUserId(e.target.value)}
        className="w-full px-4 py-2 border rounded-lg mb-3"
      />

      <input
        type="text"
        placeholder="Full Name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="w-full px-4 py-2 border rounded-lg mb-3"
      />

      {!capturedImage ? (

        <Webcam
          ref={webcamRef}
          screenshotFormat="image/jpeg"
          className="w-full rounded"
          mirrored={true}
        />

      ) : (

        <img src={capturedImage} alt="Captured" className="w-full" />

      )}

      {!capturedImage ? (

        <button
          onClick={captureImage}
          className="w-full bg-indigo-600 text-white py-3 rounded-lg mt-3"
        >
          Capture Image
        </button>

      ) : (

        <div className="flex gap-3 mt-3">

          <button
            onClick={() => setCapturedImage(null)}
            className="flex-1 bg-gray-500 text-white py-3 rounded-lg"
          >
            Retake
          </button>

          <button
            onClick={registerUser}
            disabled={loading}
            className="flex-1 bg-green-600 text-white py-3 rounded-lg"
          >
            {loading ? "Registering..." : "Register"}
          </button>

        </div>

      )}

      {message && (

        <div className={`p-4 mt-4 rounded ${
          message.type === "success"
            ? "bg-green-50 text-green-800"
            : "bg-red-50 text-red-800"
        }`}>
          {message.text}
        </div>

      )}

    </div>

  );

}

export default UserRegistration;