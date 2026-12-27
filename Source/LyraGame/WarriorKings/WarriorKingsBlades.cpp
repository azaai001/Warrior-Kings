// Builds the ada fighting blade and the eben ceremonial blade from simple shapes.

#include "WarriorKings/WarriorKingsBlades.h"

#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/Actor.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"

UStaticMeshComponent* WarriorKingsBlades::AddPiece(AActor* Owner, USceneComponent* Parent, const TCHAR* MeshPath, const FVector& Location, const FRotator& Rotation, const FVector& Scale, const FLinearColor& Color)
{
	if (Owner == nullptr || Parent == nullptr)
	{
		return nullptr;
	}

	UStaticMesh* Mesh = LoadObject<UStaticMesh>(nullptr, MeshPath);
	if (Mesh == nullptr)
	{
		return nullptr;
	}

	UStaticMeshComponent* Piece = NewObject<UStaticMeshComponent>(Owner);
	Piece->SetupAttachment(Parent);
	Piece->SetStaticMesh(Mesh);
	Piece->SetRelativeLocation(Location);
	Piece->SetRelativeRotation(Rotation);
	Piece->SetRelativeScale3D(Scale);
	Piece->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Piece->RegisterComponent();

	if (UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
	{
		if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Base, Owner))
		{
			Mid->SetVectorParameterValue(TEXT("Color"), Color);
			Mid->SetVectorParameterValue(TEXT("BaseColor"), Color);
			Piece->SetMaterial(0, Mid);
		}
	}
	return Piece;
}

void WarriorKingsBlades::BuildAda(AActor* Owner, USceneComponent* Parent, TArray<TObjectPtr<UStaticMeshComponent>>& OutPieces)
{
	const FLinearColor DarkMetal(0.12f, 0.11f, 0.10f);
	const FLinearColor Edge(0.28f, 0.26f, 0.24f);
	const FLinearColor Grip(0.18f, 0.12f, 0.08f);

	// Long dark shaft, broad flared hook at the tip, and a round guard.
	if (UStaticMeshComponent* Shaft = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(0.0f, 0.0f, 40.0f), FRotator::ZeroRotator, FVector(0.08f, 0.05f, 0.95f), DarkMetal))
	{
		OutPieces.Add(Shaft);
	}
	if (UStaticMeshComponent* Flare = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(18.0f, 0.0f, 92.0f), FRotator(0.0f, 0.0f, -28.0f), FVector(0.42f, 0.06f, 0.22f), Edge))
	{
		OutPieces.Add(Flare);
	}
	if (UStaticMeshComponent* Hook = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(34.0f, 0.0f, 78.0f), FRotator(0.0f, 0.0f, -62.0f), FVector(0.22f, 0.05f, 0.10f), DarkMetal))
	{
		OutPieces.Add(Hook);
	}
	if (UStaticMeshComponent* Guard = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"), FVector(0.0f, 0.0f, -8.0f), FRotator::ZeroRotator, FVector(0.28f, 0.28f, 0.04f), Edge))
	{
		OutPieces.Add(Guard);
	}
	if (UStaticMeshComponent* Handle = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"), FVector(0.0f, 0.0f, -28.0f), FRotator::ZeroRotator, FVector(0.07f, 0.07f, 0.28f), Grip))
	{
		OutPieces.Add(Handle);
	}
}

void WarriorKingsBlades::BuildEben(AActor* Owner, USceneComponent* Parent, TArray<TObjectPtr<UStaticMeshComponent>>& OutPieces)
{
	const FLinearColor Leaf(0.34f, 0.26f, 0.16f);
	const FLinearColor Ridge(0.55f, 0.42f, 0.22f);
	const FLinearColor Lattice(0.22f, 0.18f, 0.12f);
	const FLinearColor Gold(0.72f, 0.55f, 0.18f);
	const FLinearColor Ring(0.45f, 0.38f, 0.22f);

	if (UStaticMeshComponent* Blade = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Sphere.Sphere"), FVector(0.0f, 0.0f, 55.0f), FRotator::ZeroRotator, FVector(0.18f, 0.55f, 0.85f), Leaf))
	{
		OutPieces.Add(Blade);
	}
	if (UStaticMeshComponent* Center = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(0.0f, 0.0f, 55.0f), FRotator::ZeroRotator, FVector(0.04f, 0.06f, 0.78f), Ridge))
	{
		OutPieces.Add(Center);
	}

	// Openwork suggestion: small lattice blocks along the leaf edge and four panels.
	for (int32 Index = 0; Index < 8; ++Index)
	{
		const float Side = (Index < 4) ? -1.0f : 1.0f;
		const float Height = 28.0f + static_cast<float>(Index % 4) * 16.0f;
		if (UStaticMeshComponent* Bit = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(0.0f, Side * 22.0f, Height), FRotator::ZeroRotator, FVector(0.03f, 0.05f, 0.05f), Lattice))
		{
			OutPieces.Add(Bit);
		}
	}
	if (UStaticMeshComponent* PanelA = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(2.0f, -10.0f, 48.0f), FRotator::ZeroRotator, FVector(0.03f, 0.12f, 0.12f), Ridge))
	{
		OutPieces.Add(PanelA);
	}
	if (UStaticMeshComponent* PanelB = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(2.0f, 10.0f, 48.0f), FRotator::ZeroRotator, FVector(0.03f, 0.12f, 0.12f), Ridge))
	{
		OutPieces.Add(PanelB);
	}
	if (UStaticMeshComponent* PanelC = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(2.0f, -10.0f, 68.0f), FRotator::ZeroRotator, FVector(0.03f, 0.12f, 0.12f), Ridge))
	{
		OutPieces.Add(PanelC);
	}
	if (UStaticMeshComponent* PanelD = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(2.0f, 10.0f, 68.0f), FRotator::ZeroRotator, FVector(0.03f, 0.12f, 0.12f), Ridge))
	{
		OutPieces.Add(PanelD);
	}

	if (UStaticMeshComponent* Grip = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"), FVector(0.0f, 0.0f, 4.0f), FRotator::ZeroRotator, FVector(0.07f, 0.07f, 0.28f), Gold))
	{
		OutPieces.Add(Grip);
	}

	// Large ring at the end of the handle, set across the blade.
	for (int32 Index = 0; Index < 10; ++Index)
	{
		const float Angle = (static_cast<float>(Index) / 10.0f) * 2.0f * PI;
		const FVector Location(FMath::Cos(Angle) * 16.0f, 0.0f, -22.0f + FMath::Sin(Angle) * 16.0f);
		if (UStaticMeshComponent* Bit = AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), Location, FRotator(0.0f, 0.0f, FMath::RadiansToDegrees(Angle)), FVector(0.05f, 0.04f, 0.10f), Ring))
		{
			OutPieces.Add(Bit);
		}
	}
}
