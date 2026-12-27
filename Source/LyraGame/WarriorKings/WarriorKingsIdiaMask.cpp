// Builds a gold Idia mask from simple shapes. Not a copy of any museum object.

#include "WarriorKings/WarriorKingsIdiaMask.h"

#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/Actor.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"

namespace WarriorKingsIdiaMask
{
	static UStaticMeshComponent* AddPiece(AActor* Owner, USceneComponent* Parent, const TCHAR* MeshPath, const FVector& Location, const FRotator& Rotation, const FVector& Scale, const FLinearColor& Color)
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

	void Build(AActor* Owner, USceneComponent* Parent, TArray<TObjectPtr<UStaticMeshComponent>>& OutPieces, float Scale)
	{
		const FLinearColor Gold(0.83f, 0.62f, 0.16f);
		const FLinearColor DeepGold(0.62f, 0.42f, 0.10f);
		const FLinearColor Dark(0.18f, 0.10f, 0.04f);
		const float S = Scale;

		auto Keep = [&OutPieces](UStaticMeshComponent* Piece)
		{
			if (Piece != nullptr)
			{
				OutPieces.Add(Piece);
			}
		};

		Keep(AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Sphere.Sphere"), FVector(0.0f, 0.0f, 0.0f), FRotator::ZeroRotator, FVector(0.34f, 0.28f, 0.46f) * S, Gold));
		Keep(AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Sphere.Sphere"), FVector(-2.0f, 0.0f, 22.0f) * S, FRotator::ZeroRotator, FVector(0.36f, 0.30f, 0.22f) * S, DeepGold));

		// Cap texture: small raised dots.
		for (int32 Index = 0; Index < 10; ++Index)
		{
			const float Angle = -1.1f + static_cast<float>(Index) * 0.24f;
			const FVector Location(8.0f * S, FMath::Sin(Angle) * 12.0f * S, (24.0f + FMath::Cos(Angle) * 4.0f) * S);
			Keep(AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Sphere.Sphere"), Location, FRotator::ZeroRotator, FVector(0.035f) * S, Gold));
		}

		// Crown of small heads around the top.
		for (int32 Index = 0; Index < 9; ++Index)
		{
			const float Angle = -1.2f + static_cast<float>(Index) * 0.30f;
			const FVector Location(2.0f * S, FMath::Sin(Angle) * 16.0f * S, (34.0f + FMath::Cos(Angle) * 3.0f) * S);
			Keep(AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Sphere.Sphere"), Location, FRotator::ZeroRotator, FVector(0.07f, 0.06f, 0.08f) * S, DeepGold));
		}

		// Two vertical forehead marks.
		Keep(AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(14.0f, -4.0f, 12.0f) * S, FRotator::ZeroRotator, FVector(0.03f, 0.025f, 0.10f) * S, DeepGold));
		Keep(AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), FVector(14.0f, 4.0f, 12.0f) * S, FRotator::ZeroRotator, FVector(0.03f, 0.025f, 0.10f) * S, DeepGold));

		// Almond eyes, broad nose, and full lips.
		Keep(AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Sphere.Sphere"), FVector(14.0f, -7.0f, 4.0f) * S, FRotator::ZeroRotator, FVector(0.04f, 0.08f, 0.035f) * S, Dark));
		Keep(AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Sphere.Sphere"), FVector(14.0f, 7.0f, 4.0f) * S, FRotator::ZeroRotator, FVector(0.04f, 0.08f, 0.035f) * S, Dark));
		Keep(AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Sphere.Sphere"), FVector(16.0f, 0.0f, -2.0f) * S, FRotator::ZeroRotator, FVector(0.08f, 0.07f, 0.10f) * S, Gold));
		Keep(AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Sphere.Sphere"), FVector(14.0f, 0.0f, -12.0f) * S, FRotator::ZeroRotator, FVector(0.05f, 0.10f, 0.04f) * S, DeepGold));

		// Ears at the sides.
		Keep(AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Sphere.Sphere"), FVector(0.0f, -16.0f, 2.0f) * S, FRotator::ZeroRotator, FVector(0.06f, 0.04f, 0.10f) * S, Gold));
		Keep(AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Sphere.Sphere"), FVector(0.0f, 16.0f, 2.0f) * S, FRotator::ZeroRotator, FVector(0.06f, 0.04f, 0.10f) * S, Gold));

		// Patterned collar curving under the chin.
		for (int32 Index = 0; Index < 9; ++Index)
		{
			const float Angle = 3.5f + static_cast<float>(Index) * 0.28f;
			const FVector Location(4.0f * S, FMath::Cos(Angle) * 14.0f * S, (-16.0f + FMath::Sin(Angle) * 6.0f) * S);
			Keep(AddPiece(Owner, Parent, TEXT("/Engine/BasicShapes/Cube.Cube"), Location, FRotator::ZeroRotator, FVector(0.04f, 0.05f, 0.04f) * S, DeepGold));
		}
	}

	void SetVisible(const TArray<TObjectPtr<UStaticMeshComponent>>& Pieces, bool bVisible)
	{
		for (UStaticMeshComponent* Piece : Pieces)
		{
			if (Piece != nullptr)
			{
				Piece->SetHiddenInGame(!bVisible);
			}
		}
	}
}
