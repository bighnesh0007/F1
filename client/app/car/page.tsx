import { CarLab } from "@/components/car/CarLab";

export const metadata = {
  title: "Car lab",
  description: "Inside a 2027 Formula 1 car: an interactive cutaway, a wind tunnel and a lap simulator to race different eras of F1 on real tracks.",
};

export default function CarPage() {
  return <CarLab />;
}
