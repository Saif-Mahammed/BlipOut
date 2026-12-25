import { useEffect, useRef, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import useLoad from "@/lib/useLoad";
import { DeliveryMap } from "@/components/DeliveryMap";
import { Btn, ErrorState } from "@/components/Primitives";

export default function RiderDeliveryMap({ order }) {
  const tracking=useLoad(()=>api.orderTracking(order.id),[order.id],true,10000);
  const [sharing,setSharing]=useState(false),[error,setError]=useState("");
  const lastSent=useRef(0),inFlight=useRef(false);
  useEffect(()=>{
    if(!sharing)return undefined;
    if(!navigator.geolocation){setError("This browser does not support location sharing.");setSharing(false);return undefined;}
    let active=true;
    const failed=e=>{if(active){setError(e.code===1?"Location permission was denied. Allow location access in your browser settings.":"GPS is unavailable. Check location services and try again.");if(e.code===1)setSharing(false);}};
    const received=async position=>{
      if(!active||inFlight.current||Date.now()-lastSent.current<8000)return;
      inFlight.current=true;
      try{await api.shareDeliveryLocation(order.id,{lat:position.coords.latitude,lng:position.coords.longitude});lastSent.current=Date.now();if(active){setError("");tracking.reload();}}
      catch(e){if(active)setError(errorMessage(e));}
      finally{inFlight.current=false;}
    };
    const options={enableHighAccuracy:true,maximumAge:5000,timeout:12000};
    const watch=navigator.geolocation.watchPosition(received,failed,options);
    const timer=window.setInterval(()=>navigator.geolocation.getCurrentPosition(received,failed,options),15000);
    return()=>{active=false;navigator.geolocation.clearWatch(watch);window.clearInterval(timer);api.stopDeliveryLocation(order.id).catch(()=>{});};
  // The location watch is tied to this assignment and the rider's explicit choice.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[sharing,order.id]);
  return <section className="space-y-3" data-testid="rider-route-map">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold text-[#22252A]">Route for #{order.code}</h2><p className="text-sm text-[#4E5659]">Pickup, customer destination, and navigation.</p></div>
      <Btn onClick={()=>{setError("");setSharing(value=>!value);}} variant={sharing?"secondary":undefined}>{sharing?"Stop sharing location":"Share live location"}</Btn>
    </div>
    <p className="text-sm text-[#4E5659]">{sharing?"Your location is shared with this order's customer while the delivery is active.":"Allow location access to let the customer see you on their order map."}</p>
    {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {tracking.error?<ErrorState message={tracking.error} onRetry={tracking.reload}/>:tracking.data?<DeliveryMap tracking={tracking.data}/>:<p className="p-4 text-sm text-[#6D7578]">Loading route…</p>}
  </section>;
}
