// A cheap flock of bats over Benin City. Each bat follows its own path.

#include "WarriorKings/WarriorKingsBats.h"

#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "WarriorKings/WarriorKingsPaint.h"

#include UE_INLINE_GENERATED_CPP_BY_NAME(WarriorKingsBats)

AWarriorKingsBatFlock::AWarriorKingsBatFlock()
{
	PrimaryActorTick.bCanEverTick = true;
	USceneComponent* Root = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	SetRootComponent(Root);
}

UStaticMeshComponent* AWarriorKingsBatFlock::MakePiece(UStaticMesh* Mesh, const FLinearColor& Color)
{
	UStaticMeshComponent* Piece = NewObject<UStaticMeshComponent>(this);
	Piece->SetupAttachment(GetRootComponent());
	Piece->SetStaticMesh(Mesh);
	Piece->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Piece->SetCastShadow(false);
	Piece->RegisterComponent();

	if (UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
	{
		if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Base, this))
		{
			Mid->SetVectorParameterValue(TEXT("Color"), Color);
			Piece->SetMaterial(0, Mid);
		}
	}
	return Piece;
}

void AWarriorKingsBatFlock::Build(const FVector& CityOrigin)
{
	UStaticMesh* Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
	if (Sphere == nullptr || Cube == nullptr)
	{
		return;
	}

	SetActorLocation(CityOrigin);
	Bats.Reset();

	for (int32 Index = 0; Index < 14; ++Index)
	{
		const int32 Seed = 12000 + Index * 11;
		FWarriorKingsBat Bat;
		Bat.Body = MakePiece(Sphere, FLinearColor(0.05f, 0.04f, 0.05f));
		Bat.LeftWing = MakePiece(Cube, FLinearColor(0.08f, 0.06f, 0.07f));
		Bat.RightWing = MakePiece(Cube, FLinearColor(0.08f, 0.06f, 0.07f));
		Bat.Body->SetRelativeScale3D(FVector(0.18f, 0.12f, 0.10f));
		Bat.LeftWing->SetRelativeScale3D(FVector(0.08f, 0.42f, 0.03f));
		Bat.RightWing->SetRelativeScale3D(FVector(0.08f, 0.42f, 0.03f));

		const float Angle = WarriorKingsPaint::HashRange(Seed, 0.0f, 2.0f * PI);
		const float Distance = WarriorKingsPaint::HashRange(Seed + 1, 600.0f, 4200.0f);
		Bat.Home = FVector(FMath::Cos(Angle) * Distance, FMath::Sin(Angle) * Distance, 0.0f);
		Bat.Radius = WarriorKingsPaint::HashRange(Seed + 2, 500.0f, 1600.0f);
		Bat.Height = WarriorKingsPaint::HashRange(Seed + 3, 700.0f, 1800.0f);
		Bat.Speed = WarriorKingsPaint::HashRange(Seed + 4, 0.18f, 0.55f) * ((Index % 2 == 0) ? 1.0f : -1.0f);
		Bat.Phase = WarriorKingsPaint::HashRange(Seed + 5, 0.0f, 2.0f * PI);
		Bat.BobSpeed = WarriorKingsPaint::HashRange(Seed + 6, 0.7f, 1.8f);
		Bat.Drift = WarriorKingsPaint::HashRange(Seed + 7, 0.11f, 0.37f);
		Bat.WingSpeed = WarriorKingsPaint::HashRange(Seed + 8, 8.0f, 14.0f);
		Bats.Add(Bat);
	}
}

void AWarriorKingsBatFlock::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	FlockTime += DeltaSeconds;

	for (FWarriorKingsBat& Bat : Bats)
	{
		if (Bat.Body == nullptr)
		{
			continue;
		}

		// Two unrelated motions keep each path from reading as one shared loop.
		const float Angle = Bat.Phase + FlockTime * Bat.Speed;
		const float Wobble = FMath::Sin(FlockTime * Bat.Drift + Bat.Phase * 1.7f);
		const FVector Local(
			Bat.Home.X + FMath::Cos(Angle) * Bat.Radius + Wobble * 180.0f,
			Bat.Home.Y + FMath::Sin(Angle * 0.83f + Bat.Phase) * Bat.Radius * 0.72f,
			Bat.Height + FMath::Sin(FlockTime * Bat.BobSpeed + Bat.Phase) * 140.0f + Wobble * 60.0f);

		Bat.Body->SetRelativeLocation(Local);
		const float Flap = FMath::Sin(FlockTime * Bat.WingSpeed + Bat.Phase) * 38.0f;
		if (Bat.LeftWing != nullptr)
		{
			Bat.LeftWing->SetRelativeLocation(Local + FVector(0.0f, -28.0f, 0.0f));
			Bat.LeftWing->SetRelativeRotation(FRotator(0.0f, 0.0f, Flap));
		}
		if (Bat.RightWing != nullptr)
		{
			Bat.RightWing->SetRelativeLocation(Local + FVector(0.0f, 28.0f, 0.0f));
			Bat.RightWing->SetRelativeRotation(FRotator(0.0f, 0.0f, -Flap));
		}
	}
}
